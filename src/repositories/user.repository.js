import { paginate } from "./paginate.js";
import { MAX_ENTITY_FILES } from "../constants/index.js";
import User from "../models/user.model.js";

class UserRepository {
  async addDocument(id, metadata) {
    return User.findOneAndUpdate(
      { _id: id, ["documents." + (MAX_ENTITY_FILES - 1)]: { $exists: false } },
      { $push: { documents: metadata } },
      { returnDocument: "after", runValidators: true }
    ).select("_id");
  }

  async hasDocument(id, fileId) {
    return User.exists({ _id: id, "documents._id": fileId });
  }

  async getAll({ filters, page, limit }) {
    const query = User.find(filters)
      .select("-password -__v -documents");

    return paginate(query, { page, limit });
  }

  async getDocumentTarget(id) {
    return User.findById(id).select({ role: 1, documents: { $slice: MAX_ENTITY_FILES } }).lean();
  }

  async lockReference(id, session) {
    return User.findByIdAndUpdate(id, { $inc: { __v: 1 } }, { session, timestamps: false })
      .select("_id role").lean();
  }

  async getById(id, options = {}) {
    const { session = null } = options;

    return User.findById(id)
      .select("-password -__v")
      .session(session)
      .lean();
  }

  async getByEmail(email, options = {}) {
    const { session = null } = options;

    return User.findOne({ email })
      .session(session);
  }

  async create(userData, options = {}) {
    const { session = null } = options;

    if (!session) {
      return User.create(userData);
    }

    const [user] = await User.create(
      [userData],
      { session }
    );

    return user;
  }

  async createMany(usersData, options = {}) {
    const { session = null } = options;

    return User.insertMany(
      usersData,
      session ? { session } : {}
    );
  }

  async update(id, userData, options = {}) {
    const { session = null } = options;

    return User.findByIdAndUpdate(
      id,
      userData,
      {
        returnDocument: "after",
        runValidators: true,
        session,
      }
    ).select("-password -__v");
  }

  async delete(id, options = {}) {
    const { session = null } = options;

    return User.findByIdAndDelete(
      id,
      { session }
    );
  }
}

const userRepository = new UserRepository();

export default userRepository;
