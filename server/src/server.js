const path = require('node:path');
require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const routes = require('./routes');

const app = express();
app.use(cors()); // allow the frontend (different port) to call the API
app.use(express.json());
// The built React app sends requests to /api/airlines, /api/airports, etc.
app.use('/api', routes);

// Keep the existing endpoints available for Vite and direct API calls.
app.use(routes);

// Serve the built React app at the same address as the API.
const clientDist = path.resolve(__dirname, '../../client/dist');
app.use(express.static(clientDist));

const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
