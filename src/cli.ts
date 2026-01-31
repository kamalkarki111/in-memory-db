import * as readline from 'readline';
import { Database } from './database';
import { parseCreateTable, parseColumns, parseValues, parseWhere, parseValue } from './parser';
import { Row } from './types';

const db = new Database();
let currentUser = '';

function login(): Promise<void> {
  return new Promise((resolve) => {
    const rlLogin = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    function askUsername() {
      rlLogin.question('Username: ', (username) => {
        rlLogin.question('Password: ', (password) => {
          if (db.authenticate(username, password)) {
            currentUser = username;
            console.log(`Welcome, ${username}!`);
            resolve();
          } else {
            console.log('Invalid credentials. Try again.');
            askUsername();
          }
        });
      });
    }

    askUsername();
  });
}

async function main() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'db> '
  });
  console.log('Welcome to In-Memory DB CLI');
  await login();
  console.log('Type SQL commands, or special commands: SAVE <sessionID>, LOAD <sessionID>, SHOW TABLES, DESCRIBE <table>, SHOW TRIGGERS, CREATE USER, DROP USER, EXIT');

  rl.prompt();

  rl.on('line', (line) => {
    line = line.trim();
    if (!line) {
      rl.prompt();
      return;
    }

    const upperLine = line.toUpperCase();

    if (upperLine === 'EXIT') {
      rl.close();
      return;
    }

  if (upperLine.startsWith('SAVE ')) {
    const parts = line.split(' ');
    if (parts.length !== 2) {
      console.log('Usage: SAVE <sessionID>');
    } else {
      const sessionID = parts[1];
      try {
        db.save(sessionID);
        console.log(`Database saved to ${sessionID}.json`);
      } catch (err) {
        console.error('Error saving database:', (err as Error).message);
      }
    }
  } else if (upperLine.startsWith('LOAD ')) {
    const parts = line.split(' ');
    if (parts.length !== 2) {
      console.log('Usage: LOAD <sessionID>');
    } else {
      const sessionID = parts[1];
      try {
        db.load(sessionID);
        console.log(`Database loaded from ${sessionID}.json`);
      } catch (err) {
        console.error('Error loading database:', (err as Error).message);
      }
    }
  } else if (upperLine === 'SHOW TABLES') {
    try {
      const tables = db.showTables().map(name => ({ name }));
      console.table(tables);
    } catch (err) {
      console.error('Error:', (err as Error).message);
    }
  } else if (upperLine === 'SHOW TRIGGERS') {
    try {
      console.table(db.triggers.map(t => ({ name: t.name, table: t.table, event: t.event, column: t.column, action: t.action })));
    } catch (err) {
      console.error('Error:', (err as Error).message);
    }
  } else if (upperLine.startsWith('DESCRIBE ')) {
    const parts = line.split(' ');
    if (parts.length !== 2) {
      console.log('Usage: DESCRIBE <table>');
    } else {
      const table = parts[1];
      try {
        const info = db.describe(table);
        console.table(info);
      } catch (err) {
        console.error('Error:', (err as Error).message);
      }
    }
  } else {
    // Parse SQL commands
    try {
      const result = parseAndExecute(line);
      if (result) {
        console.table(result);
      } else {
        console.log('Query executed successfully');
      }
    } catch (err) {
      console.error('Error:', (err as Error).message);
    }
  }

  rl.prompt();
}).on('close', () => {
  console.log('Goodbye!');
  process.exit(0);
});
}

function parseAndExecute(line: string): Row[] | null {
  const upperLine = line.toUpperCase();

  // CREATE TABLE
  if (upperLine.startsWith('CREATE TABLE ')) {
    const match = line.match(/^CREATE TABLE (\w+)\s*\((.+)\)$/i);
    if (!match) throw new Error('Invalid CREATE TABLE syntax');
    const [, name, colsStr] = match;
    const { columns, pk, fks } = parseCreateTable(colsStr);
    db.createTable(name, columns, pk, fks);
    return null;
  }

  // DROP TABLE
  if (upperLine.startsWith('DROP TABLE ')) {
    const match = line.match(/^DROP TABLE (\w+)$/i);
    if (!match) throw new Error('Invalid DROP TABLE syntax');
    const [, name] = match;
    db.dropTable(name);
    return null;
  }

  // CREATE TRIGGER
  if (upperLine.startsWith('CREATE TRIGGER ')) {
    const match = line.match(/^CREATE TRIGGER (\w+) AFTER UPDATE OF (\w+) ON (\w+) BEGIN (.+) END$/i);
    if (!match) throw new Error('Invalid CREATE TRIGGER syntax');
    const [, name, column, table, action] = match;
    db.createTrigger(name, 'AFTER', 'UPDATE', table, column, action);
    return null;
  }

  // DROP TRIGGER
  if (upperLine.startsWith('DROP TRIGGER ')) {
    const match = line.match(/^DROP TRIGGER (\w+)$/i);
    if (!match) throw new Error('Invalid DROP TRIGGER syntax');
    const [, name] = match;
    db.dropTrigger(name);
    return null;
  }

  // CREATE USER
  if (upperLine.startsWith('CREATE USER ')) {
    const match = line.match(/^CREATE USER (\w+) IDENTIFIED BY '([^']+)'(?: (ROOT|USER))?$/i);
    if (!match) throw new Error('Invalid CREATE USER syntax');
    const [, username, password, roleStr] = match;
    const role: 'root' | 'user' = roleStr?.toLowerCase() === 'root' ? 'root' : 'user';
    db.createUser(username, password, role, currentUser);
    return null;
  }

  // DROP USER
  if (upperLine.startsWith('DROP USER ')) {
    const match = line.match(/^DROP USER (\w+)$/i);
    if (!match) throw new Error('Invalid DROP USER syntax');
    const [, username] = match;
    db.dropUser(username, currentUser);
    return null;
  }

  // INSERT INTO
  if (upperLine.startsWith('INSERT INTO ')) {
    const match = line.match(/^INSERT INTO (\w+)\s+VALUES\s*\((.+)\)$/i);
    if (!match) throw new Error('Invalid INSERT syntax');
    const [, table, valsStr] = match;
    const values = parseValues(valsStr);
    db.insert(table, values);
    return null;
  }

  // SELECT
  if (upperLine.startsWith('SELECT ')) {
    const match = line.match(/^SELECT (.+) FROM (\w+)(?:\s+WHERE (.+))?$/i);
    if (!match) throw new Error('Invalid SELECT syntax');
    const [, colsStr, table, whereStr] = match;
    const columns = parseColumns(colsStr);
    const where = whereStr ? parseWhere(whereStr) : null;
    return db.select(table, columns, where);
  }

  // UPDATE
  if (upperLine.startsWith('UPDATE ')) {
    const match = line.match(/^UPDATE (\w+)\s+SET (.+)(?:\s+WHERE (.+))?$/i);
    if (!match) throw new Error('Invalid UPDATE syntax');
    const [, table, setStr, whereStr] = match;
    const set: Record<string, import('./types').Value> = {};
    setStr.split(',').forEach(s => {
      const [col, val] = s.split('=').map(x => x.trim());
      set[col] = parseValue(val);
    });
    const where = whereStr ? parseWhere(whereStr) : null;
    db.update(table, set, where);
    return null;
  }

  // DELETE FROM
  if (upperLine.startsWith('DELETE FROM ')) {
    const match = line.match(/^DELETE FROM (\w+)(?:\s+WHERE (.+))?$/i);
    if (!match) throw new Error('Invalid DELETE syntax');
    const [, table, whereStr] = match;
    const where = whereStr ? parseWhere(whereStr) : null;
    db.delete(table, where);
    return null;
  }

  throw new Error('Unsupported SQL command');
}

main().catch(console.error);

