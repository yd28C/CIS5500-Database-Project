# Flight Insights

Flight Insights is a CIS 5500 web application for exploring U.S. domestic flight fares and reliability. Search a route for historical nonstop fare quotes, compare airlines’ delays and cancellations, or explore an airport’s destinations and monthly weather. Fares come from 2022 Expedia observations. Flight operations and weather come from 2025 BTS and NOAA records.

[Open the deployed application](https://cis5500-database-project.onrender.com/)

## Run locally

Use Node.js 24 with npm and a connection to the team’s populated PostgreSQL database. Obtain the database connection details privately from the project team. Express serves both the React frontend and the API, so the local demo uses one terminal.

1. Clone the repository and enter the directory containing `client/` and `server/`.

   ```bash
   git clone https://github.com/yd28C/CIS5500-Database-Project.git
   cd CIS5500-Database-Project
   ```

2. Install the dependencies and create a local configuration file. If you already have a working `server/.env`, keep it.

   ```bash
   npm --prefix client ci
   npm --prefix server ci
   cp -n server/.env.example server/.env
   ```

3. Open `server/.env` in your editor. Fill in `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` for the populated database. For Amazon RDS, use `DB_SSL=true` and set `DB_SSL_CA_FILE` to the local path of the trusted CA bundle when supplied. Keep `PORT=8080` for the commands below. Keep credentials private.

4. Build the frontend and start Express from the repository root.

   ```bash
   npm --prefix client run build
   npm --prefix server start
   ```

5. Leave the terminal running and open [localhost:8080](http://localhost:8080). On **Airports**, search for **PHL**. A populated airport overview confirms the frontend can retrieve data from PostgreSQL. Press **Ctrl+C** in the terminal to stop the server.

For frontend development with live updates, leave Express running on port 8080 and run `npm --prefix client run dev` in a second terminal from the repository root. Open the local URL printed by Vite. It forwards `/api` requests to Express.

## Run backend tests

After installing the server dependencies, run the following from the repository root. The backend unit tests mock database calls and can run independently of RDS.

```bash
npm --prefix server run coverage
```

This runs the Node.js unit tests and prints the c8 coverage summary. To run the tests alone, use `npm --prefix server test`.

## Repository guide and dependencies

| Directory | Contents |
| --- | --- |
| [client/](client/) | React interface, Vite build, and Leaflet maps. Frontend dependencies are listed in [client/package.json](client/package.json). |
| [server/](server/) | Node.js and Express API, PostgreSQL connection through `pg`, SQL queries, and tests. See the [API reference](server/API.md) and [backend dependencies](server/package.json). |
| [data_cleaning/](data_cleaning/) | Python and pandas cleaning scripts, source dataset links, PostgreSQL schema, and loading instructions. |
| [optimization/](optimization/) | Indexes, materialized views, execution plans, and performance benchmarks. |
| [.vscode/](.vscode/) | Shared editor settings. |

To prepare a separate database, follow the [data preparation guide](data_cleaning/README.md). Run its relative `code/` and `data/` commands from inside `data_cleaning/`. The guide lists the full datasets that must be downloaded separately. After loading the tables, use the [optimization scripts](optimization/README.md) to create the indexes and materialized views used by the application.
