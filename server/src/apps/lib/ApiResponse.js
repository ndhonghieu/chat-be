/**
 * Chuẩn hóa format response cho toàn bộ API
 * Dùng trong controllers thay vì res.json() trực tiếp
 */
export class ApiResponse {
  /**
   * 200 OK
   */
  static ok(res, data = null, message = 'Success') {
    return res.status(200).json({
      success: true,
      message,
      ...(data !== null && { data }),
    });
  }

  /**
   * 201 Created
   */
  static created(res, data = null, message = 'Created successfully') {
    return res.status(201).json({
      success: true,
      message,
      ...(data !== null && { data }),
    });
  }

  /**
   * 204 No Content
   */
  static noContent(res) {
    return res.status(204).send();
  }

  /**
   * Paginated response
   */
  static paginated(res, { data, pagination, message = 'Success' }) {
    return res.status(200).json({
      success: true,
      message,
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total: pagination.total,
        totalPages: pagination.totalPages,
        hasNextPage: pagination.hasNextPage,
        hasPrevPage: pagination.hasPrevPage,
      },
    });
  }
}
