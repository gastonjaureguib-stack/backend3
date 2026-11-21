export const listSort = { createdAt: -1, _id: -1 };

export const paginate = async (query, { page, limit }) => {
  const [payload, total] = await Promise.all([
    query.sort(listSort).skip((page - 1) * limit).limit(limit).lean(),
    query.model.countDocuments(query.getFilter()),
  ]);

  return {
    payload,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};
