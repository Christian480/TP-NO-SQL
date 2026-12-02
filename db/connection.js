const { MongoClient } = require("mongodb");

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const dbName = process.env.MONGODB_DB || "noel_solidaire";

const client = new MongoClient(uri);
let db = null;

async function connectDB() {
  if (!db) {
    await client.connect();
    db = client.db(dbName);
    console.log(`MongoDB connecté : ${dbName}`);
  }
  return db;
}

async function closeDB() {
  await client.close();
  db = null;
}

module.exports = { connectDB, closeDB, uri, dbName };
