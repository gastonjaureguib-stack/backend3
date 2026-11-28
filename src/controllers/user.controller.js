import userService from "../services/user.service.js";

class UserController {
  async prepareDocument(req, res, next) {
    await userService.prepareDocument(req.params.id);
    next();
  }

  async addDocument(req, res) {
    const metadata = await userService.addDocument(
      req.params.id, req.file, req.body.documentType
    );
    res.status(201).json({
      status: "success",
      message: "Documento cargado correctamente",
      payload: metadata,
    });
  }

  async getAll(req, res) {
    const { payload, pagination } = await userService.getAllUsers(req.query);

    res.status(200).json({
      status: "success",
      payload,
      pagination,
    });
  }

  async getById(req, res) {
    const { id } = req.params;

    const user = await userService.getUserById(id);

    res.status(200).json({
      status: "success",
      payload: user,
    });
  }

  async create(req, res) {
    const user = await userService.createUser(req.body);

    res.status(201).json({
      status: "success",
      message: "Usuario creado correctamente",
      payload: user,
    });
  }

  async update(req, res) {
    const { id } = req.params;

    const user = await userService.updateUser(id, req.body);

    res.status(200).json({
      status: "success",
      message: "Usuario actualizado correctamente",
      payload: user,
    });
  }

  async delete(req, res) {
    const { id } = req.params;

    await userService.deleteUser(id);

    res.status(200).json({
      status: "success",
      message: "Usuario eliminado correctamente",
    });
  }
}

const userController = new UserController();

export default userController;
