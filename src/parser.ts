import { ForeignKey, WhereClause, CreateTableResult, Value } from './types';

export function parseCreateTable(colsStr: string): CreateTableResult {
  // Parse columns, PK, FKs from (id INTEGER PRIMARY KEY, name TEXT, FOREIGN KEY (user_id) REFERENCES users(id))
  const parts = colsStr.split(',').map(s => s.trim());
  const columns: [string, string][] = [];
  let pk: string | null = null;
  const fks: ForeignKey[] = [];
  let i = 0;
  while (i < parts.length) {
    const part = parts[i];
    if (part.toUpperCase().startsWith('FOREIGN KEY')) {
      // FOREIGN KEY (col) REFERENCES table(col)
      const fkMatch = part.match(/FOREIGN KEY \((\w+)\) REFERENCES (\w+)\((\w+)\)/i);
      if (!fkMatch) throw new Error('Invalid FOREIGN KEY syntax');
      const [, col, refTable, refCol] = fkMatch;
      fks.push({ cols: [col], refTable, refCols: [refCol] });
    } else {
      // Column definition: col type [PRIMARY KEY]
      const colParts = part.split(/\s+/);
      const colName = colParts[0];
      const type = colParts[1];
      columns.push([colName, type]);
      if (colParts.length > 2 && colParts[2].toUpperCase() === 'PRIMARY' && colParts[3].toUpperCase() === 'KEY') {
        pk = colName;
      }
    }
    i++;
  }
  return { columns, pk, fks };
}

export function parseValues(str: string): string[] {
  // Simple parser for VALUES (val1, val2, 'string')
  const vals: string[] = [];
  let current = '';
  let inString = false;
  let quote = '';
  for (const char of str) {
    if (!inString && (char === "'" || char === '"')) {
      inString = true;
      quote = char;
      current += char;
    } else if (inString && char === quote) {
      inString = false;
      current += char;
    } else if (!inString && char === ',') {
      vals.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) vals.push(current);
  return vals;
}

export function parseWhere(str: string): WhereClause | null {
  // Simple: col = val
  const match = str.match(/(\w+)\s*=\s*(.+)/);
  if (match) {
    const [, col, val] = match;
    return { col: col.trim(), val: parseValue(val) };
  }
  return null;
}

export function parseValue(val: string): Value {
  val = val.trim();
  if (val.startsWith("'") && val.endsWith("'")) {
    return val.slice(1, -1);
  }
  if (val.startsWith('"') && val.endsWith('"')) {
    return val.slice(1, -1);
  }
  if (/^\d+$/.test(val)) return parseInt(val);
  if (/^\d+\.\d+$/.test(val)) return parseFloat(val);
  if (val.toLowerCase() === 'true') return true;
  if (val.toLowerCase() === 'false') return false;
  if (val.toLowerCase() === 'null') return null;
  return val;
}

export function parseColumns(str: string): string[] {
  return str.split(',').map(s => s.trim());
}