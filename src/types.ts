export interface ForeignKey {
  cols: string[];
  refTable: string;
  refCols: string[];
}

export interface Table {
  schema: Map<string, string>;
  pk: string | null;
  fks: ForeignKey[];
  data: Row[];
  nextId: number;
}

export interface Trigger {
  name: string;
  timing: 'AFTER';
  event: 'UPDATE';
  table: string;
  column: string;
  action: string;
}

export interface WhereClause {
  col: string;
  val: Value;
}

export type Value = string | number | boolean | null;

export interface Row {
  [key: string]: Value;
}

export interface User {
  username: string;
  password: string;
  role: 'root' | 'user';
}

export interface CreateTableResult {
  columns: [string, string][];
  pk: string | null;
  fks: ForeignKey[];
}