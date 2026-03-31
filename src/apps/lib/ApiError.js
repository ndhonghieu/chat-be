import { AppError } from '../middlewares/errorHandler.js';

/**
 * Tập trung tất cả error codes và factory methods
 * Dùng thay vì new AppError(...) trực tiếp trong service/controller
 */
export class ApiError {
  // ========================================
  // 400 BAD REQUEST
  // ========================================
  static badRequest(message = 'Bad request', details = null) {
    return new AppError(message, 400, 'BAD_REQUEST', details);
  }

  static missingFields(fields = []) {
    const message = fields.length
      ? `Missing required fields: ${fields.join(', ')}`
      : 'Missing required fields';
    return new AppError(message, 400, 'MISSING_FIELDS', { fields });
  }

  static invalidParticipants() {
    return new AppError('No valid participants to add to the room', 400, 'INVALID_PARTICIPANTS');
  }

  static roomFull() {
    return new AppError('Room is full (max 4 participants)', 400, 'ROOM_FULL');
  }

  static staffAlreadyAssigned() {
    return new AppError('Room already has a staff member', 400, 'STAFF_ALREADY_ASSIGNED');
  }

  static unsupportedRole(role = '') {
    return new AppError(`Unsupported role${role ? `: ${role}` : ''}`, 400, 'UNSUPPORTED_ROLE');
  }

  static roleConflict(role = '') {
    return new AppError(`Room already has a ${role} member`, 400, 'ROLE_CONFLICT');
  }

  // ========================================
  // 401 UNAUTHORIZED
  // ========================================
  static unauthorized(message = 'Unauthorized') {
    return new AppError(message, 401, 'UNAUTHORIZED');
  }

  static invalidToken() {
    return new AppError('Invalid or expired token', 401, 'INVALID_TOKEN');
  }

  static missingUserId() {
    return new AppError('User ID not found in token', 401, 'MISSING_USER_ID');
  }

  // ========================================
  // 403 FORBIDDEN
  // ========================================
  static forbidden(message = 'Forbidden') {
    return new AppError(message, 403, 'FORBIDDEN');
  }

  static accessDenied() {
    return new AppError('You do not have access to this resource', 403, 'ACCESS_DENIED');
  }

  static notParticipant() {
    return new AppError('You are not a participant of this room', 403, 'NOT_PARTICIPANT');
  }

  static staffOnly() {
    return new AppError('Only Staff can perform this action', 403, 'STAFF_ONLY');
  }

  static permissionDenied() {
    return new AppError(
      'You do not have permission to perform this action',
      403,
      'PERMISSION_DENIED',
    );
  }

  // ========================================
  // 404 NOT FOUND
  // ========================================
  static notFound(resource = 'Resource') {
    return new AppError(`${resource} not found`, 404, 'NOT_FOUND');
  }

  static roomNotFound() {
    return new AppError('Room not found', 404, 'ROOM_NOT_FOUND');
  }

  static messageNotFound() {
    return new AppError('Message not found', 404, 'MESSAGE_NOT_FOUND');
  }

  static userNotFound() {
    return new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  // ========================================
  // 409 CONFLICT
  // ========================================
  static conflict(message = 'Conflict') {
    return new AppError(message, 409, 'CONFLICT');
  }

  static roomAlreadyAccepted() {
    return new AppError('Room not found or already accepted', 409, 'ROOM_ALREADY_ACCEPTED');
  }

  // ========================================
  // 500 INTERNAL
  // ========================================
  static internal(message = 'Internal server error') {
    return new AppError(message, 500, 'INTERNAL_SERVER_ERROR');
  }
}

/**
 * Error codes enum — dùng để check ở FE
 */
export const ERROR_CODES = {
  // Auth
  UNAUTHORIZED: 'UNAUTHORIZED',
  INVALID_TOKEN: 'INVALID_TOKEN',
  MISSING_USER_ID: 'MISSING_USER_ID',

  // Validation
  MISSING_FIELDS: 'MISSING_FIELDS',
  INVALID_PARTICIPANTS: 'INVALID_PARTICIPANTS',
  UNSUPPORTED_ROLE: 'UNSUPPORTED_ROLE',

  // Room
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  ROOM_ALREADY_ACCEPTED: 'ROOM_ALREADY_ACCEPTED',
  ROLE_CONFLICT: 'ROLE_CONFLICT',
  STAFF_ALREADY_ASSIGNED: 'STAFF_ALREADY_ASSIGNED',

  // Message
  MESSAGE_NOT_FOUND: 'MESSAGE_NOT_FOUND',

  // Access
  ACCESS_DENIED: 'ACCESS_DENIED',
  NOT_PARTICIPANT: 'NOT_PARTICIPANT',
  FORBIDDEN: 'FORBIDDEN',
  STAFF_ONLY: 'STAFF_ONLY',
  PERMISSION_DENIED: 'PERMISSION_DENIED',

  // User
  USER_NOT_FOUND: 'USER_NOT_FOUND',

  // Server
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
};
