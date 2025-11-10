/**
 * Ultra Simple TurkLawAI Auth Function
 * No database, just hardcoded admin user for testing
 */

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

// SECURITY: JWT_SECRET_KEY must be set in environment variables
const JWT_SECRET = process.env.JWT_SECRET_KEY;
if (!JWT_SECRET) {
  console.error('🚨 SECURITY ERROR: JWT_SECRET_KEY environment variable is not set!');
  throw new Error('JWT_SECRET_KEY environment variable is required for security');
}

// SECURITY: Configure CORS - restrict to your frontend domain in production
const ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS ?
  process.env.ALLOWED_ORIGINS.split(',') :
  ['http://localhost:3000', 'http://localhost:5173'];

const getCorsHeaders = (origin) => {
  const isAllowed = ALLOWED_ORIGINS.includes(origin) || process.env.NODE_ENV === 'development';
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-XSS-Protection': '1; mode=block',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains'
  };
};

const corsHeaders = getCorsHeaders('*'); // Default fallback

// SECURITY: Admin credentials must be set via environment variables
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@turklawai.com';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH; // Pre-hashed password for security

const createToken = (user) => {
  return jwt.sign(
    {
      user_id: user.id,
      email: user.email
    },
    JWT_SECRET,
    { expiresIn: '8h' } // Reduced from 24h for better security
  );
};

exports.handler = async (event, context) => {
  console.log('🔧 Simple Auth Handler:', event.httpMethod, event.path);
  
  // Handle CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: '',
    };
  }

  try {
    const { httpMethod, path: requestPath, body } = event;
    
    // Parse body safely
    let parsedBody = {};
    if (body) {
      try {
        parsedBody = JSON.parse(body);
      } catch (e) {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, message: 'Invalid JSON' })
        };
      }
    }

    // Extract endpoint
    let endpoint = requestPath.replace('/.netlify/functions/auth-simple/', '');
    if (requestPath.startsWith('/api/auth/')) {
      endpoint = requestPath.replace('/api/auth/', '');
    }
    if (requestPath === '/api/health') {
      endpoint = 'health';
    }

    console.log(`🔧 Endpoint: ${httpMethod}:${endpoint}`);

    // Handle endpoints
    if (httpMethod === 'GET' && endpoint === 'health') {
      return {
        statusCode: 200,
        headers: corsHeaders,
        body: JSON.stringify({
          status: 'healthy',
          service: 'turklawai-simple-auth',
          database: 'hardcoded',
          timestamp: new Date().toISOString()
        })
      };
    }

    if (httpMethod === 'POST' && endpoint === 'verify') {
      const authHeader = event.headers.authorization || event.headers.Authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, message: 'No token provided' })
        };
      }

      const token = authHeader.substring(7);
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const user = {
          id: decoded.user_id,
          email: decoded.email,
          full_name: 'TurkLawAI Admin',
          plan: 'premium'
        };

        return {
          statusCode: 200,
          headers: corsHeaders,
          body: JSON.stringify({
            success: true,
            user: user
          })
        };
      } catch (error) {
        return {
          statusCode: 401,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, message: 'Invalid token' })
        };
      }
    }

    if (httpMethod === 'POST' && endpoint === 'login') {
      const { email, password } = parsedBody;

      if (!email || !password) {
        return {
          statusCode: 400,
          headers: corsHeaders,
          body: JSON.stringify({ success: false, message: 'Email and password required' })
        };
      }

      // SECURITY: Secure admin authentication with bcrypt
      if (email === ADMIN_EMAIL && ADMIN_PASSWORD_HASH) {
        try {
          const isValidPassword = await bcrypt.compare(password, ADMIN_PASSWORD_HASH);

          if (isValidPassword) {
            const user = {
              id: 1,
              email: ADMIN_EMAIL,
              full_name: 'TurkLawAI Admin',
              plan: 'premium'
            };

            const token = createToken(user);

            return {
              statusCode: 200,
              headers: corsHeaders,
              body: JSON.stringify({
                success: true,
                message: 'Login successful',
                user: user,
                token: token
              })
            };
          }
        } catch (bcryptError) {
          console.error('❌ Password verification error:', bcryptError);
          return {
            statusCode: 500,
            headers: corsHeaders,
            body: JSON.stringify({ success: false, message: 'Authentication error' })
          };
        }
      }

      // Generic error message to prevent user enumeration
      return {
        statusCode: 401,
        headers: corsHeaders,
        body: JSON.stringify({ success: false, message: 'Invalid credentials' })
      };
    }

    // Default response
    return {
      statusCode: 404,
      headers: corsHeaders,
      body: JSON.stringify({ success: false, message: 'Endpoint not found' })
    };

  } catch (error) {
    console.error('❌ Handler error:', error);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ 
        success: false, 
        message: 'Internal server error',
        error: error.message
      })
    };
  }
};