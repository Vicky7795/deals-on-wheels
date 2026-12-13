const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');
const dotenv = require('dotenv');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/error');
const { initSocket } = require('./config/socket');

// Load environment variables
dotenv.config();

const keyId = process.env.RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;
if (!keyId || !keySecret || keyId === 'rzp_test_placeholder_key_id' || keySecret === 'placeholder_key_secret') {
  console.info('\n==================================================================');
  console.info('💳 RAZORPAY GATEWAY NOTICE:');
  console.info('   Please configure your real Razorpay Test Mode keys in backend/.env:');
  console.info('   RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxxxx');
  console.info('   RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx');
  console.info('   Get them from: https://dashboard.razorpay.com/app/keys');
  console.info('==================================================================\n');
} else {
  console.info(`💳 Razorpay Payment Gateway Initialized with Key ID: ${keyId}`);
}

// Connect to MongoDB
connectDB();

const app = express();

// Trust first reverse proxy hop (required on Render for express-rate-limit)
app.set('trust proxy', 1);

// Security Middlewares
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        "https://checkout.razorpay.com",
        "https://*.razorpay.com",
        "https://*.rzp.io"
      ],
      scriptSrcElem: [
        "'self'",
        "'unsafe-inline'",
        "https://checkout.razorpay.com",
        "https://*.razorpay.com",
        "https://*.rzp.io"
      ],
      scriptSrcAttr: ["'unsafe-inline'"],
      connectSrc: [
        "'self'",
        "*",
        "https://api.razorpay.com",
        "https://lumberjack.razorpay.com",
        "https://*.razorpay.com",
        "https://*.rzp.io",
        "wss:",
        "ws:"
      ],
      imgSrc: [
        "'self'",
        "data:",
        "blob:",
        "https:",
        "http:",
        "https://*.razorpay.com"
      ],
      styleSrc: [
        "'self'",
        "'unsafe-inline'",
        "https://fonts.googleapis.com",
        "https://*.razorpay.com"
      ],
      fontSrc: [
        "'self'",
        "https://fonts.gstatic.com",
        "data:",
        "https://*.razorpay.com"
      ],
      frameSrc: [
        "'self'",
        "https://api.razorpay.com",
        "https://checkout.razorpay.com",
        "https://*.razorpay.com",
        "https://*.rzp.io"
      ],
      objectSrc: ["'none'"]
    }
  }
}));

// CORS Configuration
const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const devOrigins = process.env.NODE_ENV !== 'production'
  ? ['http://localhost:5173', 'http://127.0.0.1:5173']
  : [];

const allowedOrigins = [...new Set([...envOrigins, ...devOrigins])];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  exposedHeaders: ['x-rtb-fingerprint-id', 'request-id', 'Authorization']
}));

// Health check endpoint (before rate limiter and auth, without DB access)
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// Rate Limiting (Only applied in production to prevent blocking local development/testing)
if (process.env.NODE_ENV === 'production') {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 300, // limit each IP to 300 requests per windowMs
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests from this IP, please try again after 15 minutes.'
    }
  });
  app.use(limiter);
}

// Body Parsers & Logger
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('dev'));

// Static folder guard for uploaded files
const documentGuard = require('./middleware/documentGuard');
app.get('/uploads/:filename', documentGuard);

// API Routes
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/vehicles', require('./routes/vehicleRoutes'));
app.use('/api/favorites', require('./routes/favoriteRoutes'));
app.use('/api/inquiries', require('./routes/inquiryRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/reports', require('./routes/reportRoutes'));

// Serve static frontend assets only when frontend/dist exists on disk (e.g., Docker/local monolith)
const frontendDistPath = path.join(__dirname, '../frontend/dist');
const hasFrontendDist = fs.existsSync(path.join(frontendDistPath, 'index.html'));

if (process.env.NODE_ENV === 'production' && hasFrontendDist) {
  app.use(express.static(frontendDistPath));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      return next();
    }
    return res.sendFile(path.resolve(frontendDistPath, 'index.html'));
  });
}

// JSON 404 handler for unmatched routes (and all unknown routes in API-only mode)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
});

// Centralized Error Handler
app.use(errorHandler);


const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
initSocket(server, allowedOrigins);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode (Socket.io Real-time Enabled)`);
});

if (process.env.NODE_ENV === 'production' && process.env.RENDER_EXTERNAL_URL) {
  const healthUrl = `${process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '')}/api/health`;
  const KEEP_ALIVE_MS = 10 * 60 * 1000;
  setInterval(async () => {
    try {
      await fetch(healthUrl);
    } catch {
      // Swallow keep-alive errors
    }
  }, KEEP_ALIVE_MS).unref();
}


// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error(`Unhandled Rejection Error: ${err.message}`);
  // Keep server running in development
});
