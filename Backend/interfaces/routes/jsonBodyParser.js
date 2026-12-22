const express = require('express');

const defaultJsonParser = express.json();

// Team turn snapshot writes carry both benches for every turn, well past express.json's
// 100 KB default, so teamRoutes parses their body itself with a larger cap. Every other
// route keeps the default limit.
const isTeamSnapshotWrite = (req) =>
  req.method === 'PUT' && /^\/teams\/[^/]+\/[^/]+\/snapshot\/?$/.test(req.path);

const jsonBodyParser = (req, res, next) =>
  isTeamSnapshotWrite(req) ? next() : defaultJsonParser(req, res, next);

module.exports = { jsonBodyParser };
