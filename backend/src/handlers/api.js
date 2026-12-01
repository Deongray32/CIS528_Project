'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, QueryCommand } = require('@aws-sdk/lib-dynamodb');
const { serveStatic } = require('../static');
const { version: APP_VERSION } = require('../../package.json');

// Every deployment record shares this partition key; the sort key is
// "<ISO timestamp>#<run id>", so a descending Query returns newest first.
const DEPLOY_PK = 'DEPLOY';
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 50;

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function response(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

function tableName() {
  const name = process.env.TABLE_NAME;
  if (!name) {
    throw new Error('TABLE_NAME environment variable is not set');
  }
  return name;
}

function env(name, fallback = 'local') {
  const value = process.env[name];
  return value ? value : fallback;
}

function currentVersion() {
  const commitSha = env('COMMIT_SHA');
  const runId = env('RUN_ID');
  return {
    commitSha,
    shortSha: commitSha === 'local' ? 'local' : commitSha.slice(0, 7),
    commitMessage: env('COMMIT_MESSAGE'),
    commitAuthor: env('COMMIT_AUTHOR'),
    deployedAt: env('DEPLOYED_AT'),
    runId,
    runNumber: env('RUN_NUMBER'),
    runUrl: env('RUN_URL', ''),
    repoUrl: env('REPO_URL', ''),
    environment: env('ENVIRONMENT_NAME'),
    region: env('AWS_REGION'),
    appVersion: APP_VERSION,
  };
}

function parseLimit(event) {
  const raw = event.queryStringParameters && event.queryStringParameters.limit;
  if (raw === undefined) return DEFAULT_LIMIT;
  const limit = Number(raw);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new HttpError(400, `limit must be an integer between 1 and ${MAX_LIMIT}`);
  }
  return limit;
}

async function health() {
  return response(200, { status: 'ok', time: new Date().toISOString() });
}

async function version() {
  return response(200, currentVersion());
}

async function deployments(event) {
  const limit = parseLimit(event);
  const result = await ddb.send(
    new QueryCommand({
      TableName: tableName(),
      KeyConditionExpression: 'pk = :pk',
      ExpressionAttributeValues: { ':pk': DEPLOY_PK },
      ScanIndexForward: false,
      Limit: limit,
    }),
  );
  const items = (result.Items || []).map(({ pk: _pk, sk: _sk, ...rest }) => rest);
  return response(200, items);
}

const routes = {
  'GET /api/health': health,
  'GET /api/version': version,
  'GET /api/deployments': deployments,
  'GET /': serveStatic,
  'GET /{proxy+}': serveStatic,
};

exports.handler = async (event) => {
  const route = routes[event && event.routeKey];
  try {
    if (!route) {
      throw new HttpError(404, 'Route not found');
    }
    return await route(event);
  } catch (err) {
    if (err instanceof HttpError) {
      return response(err.statusCode, { message: err.message });
    }
    console.error('Unhandled error', err);
    return response(500, { message: 'Internal server error' });
  }
};
