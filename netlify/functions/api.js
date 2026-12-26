'use strict';

// Netlify Functions entry point. serverless-http translates the function
// event into a normal Express request and back.
const serverless = require('serverless-http');
const app = require('../../server.js');

exports.handler = serverless(app);
