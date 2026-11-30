import mongoose from "mongoose";

export const isConnected = () =>
  mongoose.connection.readyState === mongoose.ConnectionStates.connected;

export const checkWritablePrimary = async (signal) => {
  const result = await mongoose.connection.db.command(
    { hello: 1, maxTimeMS: 750 },
    { signal }
  );
  return result.isWritablePrimary === true && Boolean(result.setName);
};
