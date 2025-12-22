import mongoose from 'mongoose';
import os from 'os';

// Import Redis client (uncomment khi setup xong)
// import { redisClient } from '../config/redis.js';

/**
 * GET /health
 * Comprehensive health check with all service status
 */
export const healthCheck = async (req, res) => {
  const startTime = Date.now();

  try {
    // Check MongoDB
    const mongoHealth = await checkMongoDBHealth();

    // Check Redis
    const redisHealth = await checkRedisHealth();

    // System metrics
    const systemHealth = getSystemHealth();

    // Determine overall status
    const criticalServicesUp = mongoHealth.status === 'up';
    const allServicesUp = criticalServicesUp && redisHealth.status === 'up';

    let overallStatus = 'healthy';
    if (!criticalServicesUp) {
      overallStatus = 'unhealthy';
    } else if (!allServicesUp) {
      overallStatus = 'degraded';
    }

    const healthResponse = {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      responseTime: Date.now() - startTime,
      services: {
        mongodb: mongoHealth,
        redis: redisHealth,
      },
      system: systemHealth,
      environment: process.env.NODE_ENV || 'development',
      version: process.env.APP_VERSION || '1.0.0',
    };

    // Return 503 if unhealthy, 200 if healthy/degraded
    const statusCode = overallStatus === 'unhealthy' ? 503 : 200;

    return res.status(statusCode).json(healthResponse);
  } catch (error) {
    console.error('❌ Health check error:', error);

    return res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message,
      responseTime: Date.now() - startTime,
      services: {
        mongodb: { status: 'unknown', message: 'Check failed' },
        redis: { status: 'unknown', message: 'Check failed' },
      },
    });
  }
};

/**
 * Check MongoDB connection health
 */
async function checkMongoDBHealth() {
  const startTime = Date.now();

  try {
    const state = mongoose.connection.readyState;
    const stateMap = {
      0: 'disconnected',
      1: 'connected',
      2: 'connecting',
      3: 'disconnecting',
    };

    if (state !== 1) {
      return {
        status: 'down',
        state: stateMap[state],
        message: `MongoDB is ${stateMap[state]}`,
        responseTime: Date.now() - startTime,
      };
    }

    // Ping database to verify connection
    await mongoose.connection.db.admin().ping();

    return {
      status: 'up',
      state: 'connected',
      message: 'Connected and responsive',
      responseTime: Date.now() - startTime,
      database: mongoose.connection.db.databaseName,
      host: mongoose.connection.host,
    };
  } catch (error) {
    return {
      status: 'down',
      message: error.message,
      responseTime: Date.now() - startTime,
    };
  }
}

/**
 * Check Redis connection health
 */
async function checkRedisHealth() {
  const startTime = Date.now();

  try {
    // TODO: Uncomment khi setup Redis
    // const isConnected = redisClient && (redisClient.isOpen || redisClient.isReady);
    //
    // if (!isConnected) {
    //   return {
    //     status: 'down',
    //     message: 'Redis is not connected',
    //     responseTime: Date.now() - startTime,
    //   };
    // }
    //
    // // Ping Redis
    // const pong = await redisClient.ping();
    //
    // return {
    //   status: 'up',
    //   message: 'Connected and responsive',
    //   responseTime: Date.now() - startTime,
    //   ping: pong,
    // };

    // Temporary: Return not configured until Redis is setup
    return {
      status: 'not_configured',
      message: 'Redis client not initialized',
      responseTime: 0,
    };
  } catch (error) {
    return {
      status: 'down',
      message: error.message,
      responseTime: Date.now() - startTime,
    };
  }
}

/**
 * Get system health metrics
 */
function getSystemHealth() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  // Process memory
  const processMemory = process.memoryUsage();

  return {
    memory: {
      system: {
        total: Math.round(totalMem / 1024 / 1024), // MB
        used: Math.round(usedMem / 1024 / 1024), // MB
        free: Math.round(freeMem / 1024 / 1024), // MB
        percentage: Math.round((usedMem / totalMem) * 100),
      },
      process: {
        heapUsed: Math.round(processMemory.heapUsed / 1024 / 1024), // MB
        heapTotal: Math.round(processMemory.heapTotal / 1024 / 1024), // MB
        rss: Math.round(processMemory.rss / 1024 / 1024), // MB
        external: Math.round(processMemory.external / 1024 / 1024), // MB
      },
    },
    cpu: {
      cores: os.cpus().length,
      model: os.cpus()[0]?.model || 'Unknown',
      loadAverage: os.loadavg().map((load) => Math.round(load * 100) / 100),
    },
    platform: {
      type: os.type(),
      platform: os.platform(),
      arch: os.arch(),
      nodeVersion: process.version,
      hostname: os.hostname(),
    },
  };
}

/**
 * GET /health/ready
 * Readiness probe - checks if app is ready to receive traffic
 * Used by Kubernetes/Docker to know when to start routing traffic
 */
export const readinessCheck = async (req, res) => {
  try {
    const mongoState = mongoose.connection.readyState;

    // App is ready only if MongoDB is connected
    if (mongoState === 1) {
      return res.status(200).json({
        status: 'ready',
        message: 'Application is ready to serve traffic',
        timestamp: new Date().toISOString(),
        checks: {
          mongodb: 'connected',
        },
      });
    } else {
      return res.status(503).json({
        status: 'not_ready',
        message: 'Application is not ready to serve traffic',
        timestamp: new Date().toISOString(),
        reason: 'Database not connected',
      });
    }
  } catch (error) {
    return res.status(503).json({
      status: 'not_ready',
      message: 'Application is not ready to serve traffic',
      error: error.message,
    });
  }
};

/**
 * GET /health/live
 * Liveness probe - checks if app is alive and not hanging
 * Used by Kubernetes/Docker to restart container if hanging
 */
export const livenessCheck = (req, res) => {
  return res.status(200).json({
    status: 'alive',
    message: 'Application is alive',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    pid: process.pid,
  });
};
