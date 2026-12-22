const { db } = require('../infrastructure/mongodbOptions');
const { TeamSnapshotEntity } = require('./TeamSnapshotEntity');

const COLLECTION = 'teamTurnSnapshots';

const collection = () => db.collection(COLLECTION);

let indexReady;
const ensureIndex = () => {
  indexReady ??= collection()
    .createIndex({ userId: 1, teamName: 1 }, { unique: true })
    .catch((err) => {
      indexReady = undefined;
      throw err;
    });
  return indexReady;
};

const saveSnapshot = async (userId, teamName, snapshot) => {
  await ensureIndex();
  await collection().replaceOne(
    { userId, teamName },
    { userId, teamName, ...snapshot.toStoredDoc(), updatedAt: new Date() },
    { upsert: true },
  );
};

const findSnapshot = async (userId, teamName) => {
  const doc = await collection().findOne({ userId, teamName });
  return doc ? TeamSnapshotEntity.fromStoredDoc(doc) : null;
};

const deleteSnapshot = async (userId, teamName) => {
  await collection().deleteOne({ userId, teamName });
};

const deleteAllSnapshots = async (userId) => {
  await collection().deleteMany({ userId });
};

// When a guest signs in, their snapshots move to the account. If the account already
// has a snapshot for the same team name, the account's copy is kept and the guest's
// duplicate is dropped, so the unique (userId, teamName) index never blocks sign-in.
const reassignOwner = async (oldUserId, newUserId) => {
  const existingTeamNames = await collection().distinct('teamName', { userId: newUserId });
  if (existingTeamNames.length > 0) {
    await collection().deleteMany({ userId: oldUserId, teamName: { $in: existingTeamNames } });
  }
  const outcome = await collection().updateMany({ userId: oldUserId }, { $set: { userId: newUserId } });
  return outcome.modifiedCount;
};

module.exports = { saveSnapshot, findSnapshot, deleteSnapshot, deleteAllSnapshots, reassignOwner };
