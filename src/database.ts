import * as fs from 'fs';
import * as path from 'path';
import { Table, Trigger, ForeignKey, WhereClause, Row, Value } from './types';
import { parseCreateTable, parseWhere, parseValues, parseValue } from './parser';

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir);
}

export class Database {
  tables: Map<string, Table> = new Map();
  triggers: Trigger[] = [];
  users: Map<string, import('./types').User> = new Map([['root', { username: 'root', password: 'root', role: 'root' }]]);

  createTable(name: string, columns: [string, string][], pk: string | null, fks: ForeignKey[]): void {
    if (this.tables.has(name)) throw new Error(`Table ${name} already exists`);
    const schema = new Map<string, string>();
    columns.forEach(([col, type]) => {
      schema.set(col.trim(), type.trim());
    });

    // Check FK references exist
    for (const fk of fks) {
      if (!this.tables.has(fk.refTable)) {
        throw new Error(`Referenced table ${fk.refTable} does not exist`);
      }
      const refT = this.tables.get(fk.refTable)!;
      if (!refT.pk || refT.pk !== fk.refCols[0]) {
        throw new Error(`Foreign key references non-primary key in ${fk.refTable}`);
      }
    }

    this.tables.set(name, { schema, pk, fks, data: [], nextId: 1 });
  }

  dropTable(name: string): void {
    if (!this.tables.has(name)) throw new Error(`Table ${name} does not exist`);

    // Check if referenced by others
    for (const [refTableName, refT] of this.tables) {
      for (const fk of refT.fks) {
        if (fk.refTable === name) {
          throw new Error(`Cannot drop table ${name}: referenced by ${refTableName}`);
        }
      }
    }

    this.tables.delete(name);
    // Remove triggers on this table
    this.triggers = this.triggers.filter(t => t.table !== name);
  }

  createTrigger(name: string, timing: 'AFTER', event: 'UPDATE', table: string, column: string, action: string): void {
    if (this.triggers.find(t => t.name === name)) throw new Error(`Trigger ${name} already exists`);
    if (!this.tables.has(table)) throw new Error(`Table ${table} does not exist`);
    this.triggers.push({ name, timing, event, table, column, action });
  }

  dropTrigger(name: string): void {
    const index = this.triggers.findIndex(t => t.name === name);
    if (index === -1) throw new Error(`Trigger ${name} does not exist`);
    this.triggers.splice(index, 1);
  }

  createUser(username: string, password: string, role: 'root' | 'user', currentUser: string): void {
    if (this.users.get(currentUser)?.role !== 'root') throw new Error('Only root can create users');
    if (this.users.has(username)) throw new Error(`User ${username} already exists`);
    this.users.set(username, { username, password, role });
  }

  dropUser(username: string, currentUser: string): void {
    if (this.users.get(currentUser)?.role !== 'root') throw new Error('Only root can drop users');
    if (username === 'root') throw new Error('Cannot drop root user');
    if (!this.users.has(username)) throw new Error(`User ${username} does not exist`);
    this.users.delete(username);
  }

  authenticate(username: string, password: string): boolean {
    const user = this.users.get(username);
    return user ? user.password === password : false;
  }

  insert(table: string, values: Value[]): void {
    const t = this.tables.get(table);
    if (!t) throw new Error('Table not found');
    const row: Row = {};
    const cols = Array.from(t.schema.keys());
    if (values.length !== cols.length) throw new Error('Column count mismatch');
    cols.forEach((col, i) => {
      let val = values[i];
      if (t.pk === col && val === null && t.schema.get(col) === 'INTEGER') {
        val = t.nextId++;
      }
      row[col] = val;
    });

    // Check PK uniqueness
    if (t.pk && row[t.pk] !== null) {
      const pk = t.pk;
      const existing = t.data.find(r => r[pk] === row[pk]);
      if (existing) throw new Error(`Duplicate primary key: ${row[pk]}`);
    }

    // Check FKs
    for (const fk of t.fks) {
      const fkVal = row[fk.cols[0]];
      if (fkVal !== null) {
        const refT = this.tables.get(fk.refTable);
        if (!refT) throw new Error(`Referenced table ${fk.refTable} not found`);
        const exists = refT.data.some(r => r[fk.refCols[0]] === fkVal);
        if (!exists) throw new Error(`Foreign key violation: ${fkVal} not found in ${fk.refTable}`);
      }
    }

    t.data.push(row);
  }

  select(table: string, columns: string[], where: WhereClause | null): Row[] {
    const t = this.tables.get(table);
    if (!t) throw new Error('Table not found');
    let data = t.data;
    if (where) {
      data = data.filter(row => row[where.col] == where.val);
    }
    const cols = columns.includes('*') ? Array.from(t.schema.keys()) : columns;
    return data.map(row => {
      const r: Row = {};
      cols.forEach(c => r[c] = row[c]);
      return r;
    });
  }

  update(table: string, set: Record<string, Value>, where: WhereClause | null): void {
    const t = this.tables.get(table);
    if (!t) throw new Error('Table not found');
    let data = t.data;
    if (where) {
      data = data.filter(row => row[where.col] == where.val);
    }
    data.forEach(row => {
      const oldRow: Row = { ...row };
      const newRow: Row = { ...row, ...set };

      // Check PK
      if (t.pk && set[t.pk] !== undefined) {
        if (set[t.pk] === null) throw new Error('Primary key cannot be null');
        const pk = t.pk;
        const existing = t.data.find(r => r !== row && r[pk] === set[pk]);
        if (existing) throw new Error(`Duplicate primary key: ${set[pk]}`);
      }

      // Check FKs
      for (const fk of t.fks) {
        if (set[fk.cols[0]] !== undefined) {
          const fkVal = set[fk.cols[0]];
          if (fkVal !== null) {
            const refT = this.tables.get(fk.refTable);
            if (!refT) throw new Error(`Referenced table ${fk.refTable} not found`);
            const exists = refT.data.some(r => r[fk.refCols[0]] === fkVal);
            if (!exists) throw new Error(`Foreign key violation: ${fkVal} not found in ${fk.refTable}`);
          }
        }
      }

      Object.assign(row, set);

      // Fire triggers AFTER UPDATE
      for (const trig of this.triggers) {
        if (trig.timing === 'AFTER' && trig.event === 'UPDATE' && trig.table === table && trig.column && oldRow[trig.column] != newRow[trig.column]) {
          this.executeTrigger(trig, oldRow, newRow);
        }
      }
    });
  }

  delete(table: string, where: WhereClause | null): void {
    const t = this.tables.get(table);
    if (!t) throw new Error('Table not found');
    let toDelete = t.data;
    if (where) {
      toDelete = t.data.filter(row => row[where.col] == where.val);
    }

    // Check FK references
    for (const [refTableName, refT] of this.tables) {
      for (const fk of refT.fks) {
        if (fk.refTable === table) {
          for (const row of toDelete) {
            const refVal = row[fk.refCols[0]];
            const referencing = refT.data.some(r => r[fk.cols[0]] === refVal);
            if (referencing) throw new Error(`Cannot delete: referenced by ${refTableName}`);
          }
        }
      }
    }

    if (where) {
      t.data = t.data.filter(row => !(row[where.col] == where.val));
    } else {
      t.data = [];
    }
  }

  showTables(): string[] {
    return Array.from(this.tables.keys());
  }

  describe(table: string): { name: string; type: string; key: string }[] {
    const t = this.tables.get(table);
    if (!t) throw new Error('Table not found');
    const result = Array.from(t.schema.entries()).map(([name, type]) => ({
      name,
      type,
      key: t.pk === name ? 'PRI' : t.fks.some(fk => fk.cols[0] === name) ? 'MUL' : ''
    }));
    return result;
  }

  save(sessionID: string): void {
    const data: Record<string, any> = {};
    for (const [name, t] of this.tables) {
      data[name] = { schema: Array.from(t.schema.entries()), pk: t.pk, fks: t.fks, data: t.data, nextId: t.nextId };
    }
    const users = Array.from(this.users.entries());
    const fullData = { tables: data, triggers: this.triggers, users };
    fs.writeFileSync(path.join(dataDir, `${sessionID}.json`), JSON.stringify(fullData, null, 2));
  }

  load(sessionID: string): void {
    const filePath = path.join(dataDir, `${sessionID}.json`);
    if (!fs.existsSync(filePath)) throw new Error('Session not found');
    const fullData = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    this.tables.clear();
    this.triggers = [];
    this.users.clear();
    this.users.set('root', { username: 'root', password: 'root', role: 'root' }); // Always have root
    for (const [name, t] of Object.entries(fullData.tables as Record<string, any>)) {
      this.tables.set(name, { schema: new Map(t.schema), pk: t.pk, fks: t.fks, data: t.data, nextId: t.nextId });
    }
    this.triggers = fullData.triggers || [];
    const users = fullData.users || [];
    for (const [username, user] of users) {
      if (username !== 'root') this.users.set(username, user);
    }
  }



  private executeTrigger(trig: Trigger, oldRow: Row, newRow: Row): void {
    let action = trig.action;
    // Replace :OLD.col and :NEW.col
    for (const col in oldRow) {
      action = action.replace(new RegExp(':OLD\\.' + col, 'g'), JSON.stringify(oldRow[col]));
      action = action.replace(new RegExp(':NEW\\.' + col, 'g'), JSON.stringify(newRow[col]));
    }
    // Now parse and execute the action as SQL
    try {
      this.executeSQL(action);
    } catch (err) {
      console.error(`Trigger ${trig.name} failed:`, (err as Error).message);
    }
  }

  private executeSQL(sql: string): void {
    // Simplified version of parseAndExecute, but without returning result
    const upperSql = sql.toUpperCase().trim();
    if (upperSql.startsWith('UPDATE ')) {
      const match = sql.match(/^UPDATE (\w+)\s+SET (.+)(?:\s+WHERE (.+))?$/i);
      if (!match) throw new Error('Invalid UPDATE in trigger');
      const [, table, setStr, whereStr] = match;
      const set: Record<string, Value> = {};
      setStr.split(',').forEach(s => {
        const [col, val] = s.split('=').map(x => x.trim());
        set[col] = parseValue(val);
      });
      const where = whereStr ? parseWhere(whereStr) : null;
      this.update(table, set, where);
    } else {
      throw new Error('Unsupported SQL in trigger');
    }
  }
}