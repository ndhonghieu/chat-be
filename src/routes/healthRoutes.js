import express from 'express';
import {
  healthCheck,
  readinessCheck,
  livenessCheck,
} from '../apps/controllers/healthController.js';

const router = express.Router();

/**
 * @route   GET /health
 * @desc    Comprehensive health check with service status
 * @access  Public (no authentication required)
 * @returns {Object} Health status of all services
 */
router.get('/', healthCheck);

/**
 * @route   GET /health/ready
 * @desc    Readiness probe for Kubernetes/Docker
 * @access  Public
 * @returns {Object} Ready status
 */
router.get('/ready', readinessCheck);

/**
 * @route   GET /health/live
 * @desc    Liveness probe for Kubernetes/Docker
 * @access  Public
 * @returns {Object} Alive status
 */
router.get('/live', livenessCheck);

export default router;
