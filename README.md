# In-Memory Database CLI Tool

A TypeScript-based CLI tool for an in-memory relational database with full CRUD operations, constraints, triggers, and persistence. Features strict typing and proper interfaces for type safety.

## Features

- **CRUD Operations**: Full support for Create, Read, Update, Delete operations via SQL commands.
- **SQL Queries**: Execute SQL-like queries similar to MySQL.
- **Persistence**: Save and load database sessions to/from JSON files.
- **Triggers**: Support for AFTER UPDATE triggers on column changes.
- **User Authentication**: Login system with username/password authentication.
- **User Management**: Root users can create and drop other users.
- **Schema Inspection**: View database and table schemas.
- **Interactive REPL**: Command-line interface for executing commands interactively.

## Installation

1. Clone or download the project.
2. Run `npm install` to install dependencies.
3. Run `npm run build` to compile TypeScript.

## Usage

Start the CLI tool:

```bash
npm start
```

This will prompt for login credentials, then launch the interactive prompt: `db> `

### Commands

#### SQL Commands
Execute basic SQL-like statements:

- `CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, salary INTEGER);`
- `CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT, FOREIGN KEY (user_id) REFERENCES users(id));`
- `CREATE TRIGGER update_bonus AFTER UPDATE OF salary ON users BEGIN UPDATE users SET bonus = :NEW.salary * 0.1 WHERE id = :NEW.id; END;`
- `DROP TRIGGER update_bonus;`
- `DROP TABLE posts;` (fails if referenced)
- `INSERT INTO users VALUES (NULL, 'Alice', 50000);`
- `INSERT INTO posts VALUES (NULL, 1, 'Hello World');`
- `SELECT * FROM users;`
- `SELECT * FROM posts WHERE user_id = 1;`
- `UPDATE users SET salary = 60000 WHERE id = 1;` (triggers update bonus)
- `DELETE FROM posts WHERE id = 1;` (fails if referenced)
- `CREATE USER alice IDENTIFIED BY 'pass123' USER;` (as root)
- `DROP USER alice;` (as root)

#### Special Commands

- **SAVE <sessionID>**: Save the current in-memory database to a file.
  - Example: `SAVE mysession`
  - Saves to `./data/mysession.db`

- **LOAD <sessionID>**: Load a saved database session into memory.
  - Example: `LOAD mysession`
  - Loads from `./data/mysession.db`

- **SHOW TABLES**: Display all tables in the database.
  - Example: `SHOW TABLES`

- **DESCRIBE <table>**: Show the schema of a specific table.
  - Example: `DESCRIBE users`

- **SHOW TRIGGERS**: List all triggers.
  - Example: `SHOW TRIGGERS`

- **CREATE USER <username> IDENTIFIED BY '<password>' [ROOT|USER]**: Create a new user (root only).
- **DROP USER <username>**: Delete a user (root only).
- **EXIT**: Quit the CLI tool.

### Examples

1. Create tables with relationships:
   ```
   db> CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT);
   Query executed successfully
   db> CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL, user_id INTEGER, FOREIGN KEY (user_id) REFERENCES users(id));
   Query executed successfully
   ```

2. Insert data:
   ```
   db> INSERT INTO users VALUES (NULL, 'Alice');
   Query executed successfully
   db> INSERT INTO products VALUES (NULL, 'Laptop', 999.99, 1);
   Query executed successfully
   ```

3. Query data:
   ```
   db> SELECT * FROM products;
   ┌────┬────────┬───────┐
   │ id │ name   │ price │
   ├────┼────────┼───────┤
   │ 1  │ Laptop │ 999.99│
   └────┴────────┴───────┘
   ```

4. Save the session:
   ```
   db> SAVE mysession
   Database saved to mysession.json
   ```

5. Load a session:
   ```
   db> LOAD mysession
   Database loaded from mysession.json
   ```

6. Show tables:
   ```
   db> SHOW TABLES
   ┌──────────┐
   │ name     │
   ├──────────┤
   │ products │
   └──────────┘
   ```

7. Describe a table:
   ```
   db> DESCRIBE products
   ┌──────┬─────────┬─────────┬─────┐
   │ name │ type    │ key     │
   ├──────┼─────────┼─────────┼─────┤
   │ id   │ INTEGER │ PRI     │
   │ name │ TEXT    │         │
   │ price│ REAL    │         │
   │ user_id│ INTEGER│ MUL    │
   └──────┴─────────┴─────────┴─────┘
   ```

## Notes

- The database is in-memory, meaning changes are lost unless saved.
- Persistence is achieved by serializing the database to JSON files in the `./data/` directory.
- Basic SQL-like syntax is supported with PRIMARY KEY and FOREIGN KEY constraints.
- Referential integrity is enforced on INSERT, UPDATE, DELETE operations.
- Tables should be designed following database normalization principles (1NF, 2NF, 3NF, etc.) to avoid data anomalies. The tool does not automatically enforce or check normalization but assumes proper design.
- A default root user exists with username 'root' and password 'root'. Only root can manage users.

## Development

- `npm run build`: Compile TypeScript to JavaScript
- `npm run dev`: Watch mode for development
- `npm start`: Build and run the CLI

## TypeScript Features

- Strict type checking with no `any` types
- Proper interfaces for database entities (Table, Trigger, etc.)
- Union types for values (string | number | boolean | null)
- Type-safe parsing and operations

## Dependencies

- `typescript`: TypeScript compiler
- `@types/node`: Type definitions for Node.js
- Built-in Node.js modules: `readline`, `fs`, `path`

## License

ISC