import { parseListQuery } from "../validations/pagination.validation.js";
import { userListSchema } from "../validations/user.validation.js";
import { MAX_ENTITY_FILES } from "../constants/index.js";
import bcrypt from "bcrypt";
import mongoose from "mongoose";
import orderRepository from "../repositories/order.repository.js";
import deliveryRepository from "../repositories/delivery.repository.js";

import userRepository from "../repositories/user.repository.js";
import AppError from "../utils/AppError.js";
import { persistFile } from "./file.service.js";
import { discardFiles } from "../utils/file.utils.js";

class UserService {
  async prepareDocument(id) {
    const user = await userRepository.getDocumentTarget(id);
    if (!user) throw new AppError("USER_NOT_FOUND");
    if (user.documents?.length >= MAX_ENTITY_FILES) throw new AppError("FILE_QUOTA_EXCEEDED");
  }

  async addDocument(id, file, documentType) {
    return persistFile({
      file,
      documentType,
      entityId: id,
      entityType: "User",
      append: (metadata) => userRepository.addDocument(id, metadata),
      isAssociated: (fileId) => userRepository.hasDocument(id, fileId),
      missingError: async () => {
        await this.prepareDocument(id);
        return new AppError("FILE_QUOTA_EXCEEDED");
      },
    });
  }

  async getAllUsers(query) {
    return userRepository.getAll(parseListQuery(userListSchema, query));
  }

  async getUserById(id) {
    const user = await userRepository.getById(id);

    if (!user) {
      throw new AppError("USER_NOT_FOUND");
    }

    return user;
  }

  async createUser(userData) {
    const existingUser = await userRepository.getByEmail(
      userData.email
    );

    if (existingUser) {
      throw new AppError("EMAIL_ALREADY_EXISTS");
    }

    const hashedPassword = await bcrypt.hash(
      userData.password,
      10
    );

    const data = {
      ...userData,
      password: hashedPassword,
    };

    const user = await this.writeUser(() => userRepository.create(data));

    return {
      _id: user._id,
      id: user._id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async updateUser(id, userData) {
    const existingUser = await userRepository.getById(id);

    if (!existingUser) {
      throw new AppError("USER_NOT_FOUND");
    }

    const data = { ...userData };

    if (data.email) {
      const userWithSameEmail =
        await userRepository.getByEmail(data.email);

      if (
        userWithSameEmail &&
        userWithSameEmail._id.toString() !== id
      ) {
        throw new AppError("EMAIL_ALREADY_EXISTS");
      }
    }

    if (data.password) {
      data.password = await bcrypt.hash(
        data.password,
        10
      );
    }

    const updated = await this.writeUser(() => userRepository.update(id, data));
    if (!updated) throw new AppError("USER_NOT_FOUND");
    return updated;
  }

  async writeUser(write) {
    try {
      return await write();
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.email) {
        throw new AppError("EMAIL_ALREADY_EXISTS");
      }
      throw error;
    }
  }

  async deleteUser(id) {
    const deleted = await mongoose.connection.transaction(async (session) => {
      if (!(await userRepository.lockReference(id, session))) {
        throw new AppError("USER_NOT_FOUND");
      }
      if (await orderRepository.existsByUserId(id, session) ||
          await deliveryRepository.existsByDriverId(id, session)) {
        throw new AppError("USER_IN_USE");
      }
      return userRepository.delete(id, { session });
    });

    if (deleted) {
      await discardFiles((deleted.documents ?? []).map((file) => file.path));
    }

    return deleted;
  }
}

const userService = new UserService();

export default userService;
