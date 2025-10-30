# API Contract Documentation

## Table of Contents
- [Overview](#overview)
- [Authentication](#authentication)
  - [Steam Authentication Flow](#steam-authentication-flow)
- [API Endpoints](#api-endpoints)
  - [Authentication Endpoints](#authentication-endpoints)
  - [Profile Endpoints](#profile-endpoints)
  - [Analytics Endpoints](#analytics-endpoints)
  - [Test Endpoints](#test-endpoints)
- [Error Handling](#error-handling)
- [Frontend Integration](#frontend-integration)
- [Unused Endpoints & Follow-up Actions](#unused-endpoints--follow-up-actions)

---

## Overview

This document describes the API contract for the Express backend server. The API is organized under the `/api` namespace and provides endpoints for:

- User authentication (email/password and Steam OAuth)
- Player profile retrieval (via OpenDota API integration)
- Player statistics and match history
- Analytics data (internal database)

**Base URL**: `http://localhost:5000/api` (development)

**Common Headers**:
```
Content-Type: application/json
Authorization: Bearer <JWT_TOKEN> (for protected routes)
```

---

## Authentication

The API supports two authentication methods:

1. **JWT (JSON Web Tokens)**: Used for session management after successful login
2. **Steam OpenID**: OAuth-based authentication via Steam

### JWT Token Format

Tokens are issued with a 7-day expiration and contain the user's MongoDB `_id`:

```json
{
  "id": "507f1f77bcf86cd799439011"
}
```

Tokens must be included in the `Authorization` header:
```
Authorization: Bearer <token>
```

### Steam Authentication Flow

The Steam authentication uses a **popup + postMessage** pattern:

#### Flow Diagram

```
Frontend                Backend                Steam
    |                      |                      |
    |--Open Popup--------->|                      |
    |  GET /api/auth/steam |                      |
    |                      |--Redirect----------->|
    |                      |                      |
    |                      |<--User Authorizes----|
    |                      |                      |
    |                      |<--Callback-----------|
    |                      |  /api/auth/steam/    |
    |                      |  callback            |
    |                      |                      |
    |<--postMessage--------|                      |
    |  {type: 'STEAM_      |                      |
    |   AUTH_SUCCESS',     |                      |
    |   data: {token,user}}|                      |
    |                      |                      |
    |--Close Popup---------|                      |
    |                      |                      |
```

#### Implementation Details

1. **Frontend opens popup**: 
   ```javascript
   const popup = window.open(
     'http://localhost:5000/api/auth/steam',
     'Steam Login',
     'width=800,height=600'
   );
   ```

2. **Backend redirects to Steam**: The `/api/auth/steam` endpoint redirects to Steam's OpenID login page

3. **Steam callback**: After authentication, Steam redirects to `/api/auth/steam/callback`

4. **Backend sends HTML with postMessage**:
   ```javascript
   window.opener.postMessage(
     {
       type: 'STEAM_AUTH_SUCCESS',
       data: {
         token: '<JWT_TOKEN>',
         user: { id, steamId, steamDisplayName, steamAvatar }
       }
     },
     '*'
   );
   ```

5. **Frontend receives message**:
   ```javascript
   window.addEventListener('message', (event) => {
     if (event.data.type === 'STEAM_AUTH_SUCCESS') {
       const { token, user } = event.data.data;
       // Store token and user data
     }
   });
   ```

---

## API Endpoints

### Authentication Endpoints

#### POST `/api/auth/register`

Register a new user with email and password.

**Authentication**: None (public)

**Request Body**:
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Validation**:
- `email`: Must be a valid email address
- `password`: Minimum 6 characters

**Success Response** (201 Created):
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "email": "user@example.com",
    "steamAvatar": null
  }
}
```

**Error Responses**:
- **400 Bad Request**: Validation errors or user already exists
  ```json
  {
    "errors": [
      {
        "msg": "Пожалуйста, укажите корректный email",
        "param": "email",
        "location": "body"
      }
    ]
  }
  ```
  or
  ```json
  {
    "message": "Пользователь уже существует"
  }
  ```
- **500 Internal Server Error**: Server error
  ```json
  {
    "message": "Ошибка сервера"
  }
  ```

---

#### POST `/api/auth/login`

Login with email and password.

**Authentication**: None (public)

**Request Body**:
```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Validation**:
- `email`: Must be a valid email address
- `password`: Minimum 6 characters

**Success Response** (200 OK):
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "email": "user@example.com",
    "avatar": "https://steamcdn-a.akamaihd.net/steamcommunity/public/images/avatars/...",
    "name": "PlayerName"
  }
}
```

**Error Responses**:
- **400 Bad Request**: Invalid credentials or validation errors
  ```json
  {
    "message": "Неверные учетные данные"
  }
  ```
- **500 Internal Server Error**: Server error
  ```json
  {
    "message": "Ошибка сервера"
  }
  ```

**Side Effects**:
- Updates the `lastLogin` timestamp for the user

---

#### GET `/api/auth/steam`

Initiates Steam authentication flow. Opens Steam's OpenID login page.

**Authentication**: None (public)

**Response**: HTTP 302 Redirect to Steam OpenID login page

**Usage**: Should be opened in a popup window from the frontend

---

#### GET `/api/auth/steam/callback`

Handles the callback from Steam after authentication.

**Authentication**: None (handled by Passport Steam strategy)

**Query Parameters**: Provided automatically by Steam OpenID

**Success Response** (200 OK):
Returns an HTML page with embedded JavaScript that:
1. Contains the authentication data (token and user info)
2. Sends a `postMessage` to the parent window
3. Auto-closes the popup after 1 second

**HTML Response**:
```html
<!DOCTYPE html>
<html>
<head>
    <title>Авторизация через Steam</title>
    <script>
        const authData = {
          "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
          "user": {
            "id": "507f1f77bcf86cd799439011",
            "steamId": "76561198058201406",
            "steamDisplayName": "PlayerName",
            "steamAvatar": "https://steamcdn-a.akamaihd.net/steamcommunity/public/images/avatars/..."
          }
        };
        
        window.onload = function() {
            if (window.opener) {
                window.opener.postMessage(
                  { type: 'STEAM_AUTH_SUCCESS', data: authData },
                  '*'
                );
                setTimeout(function() { window.close(); }, 1000);
            }
        };
    </script>
</head>
<body>
    <h3>Авторизация успешна</h3>
    <p>Окно будет закрыто автоматически...</p>
</body>
</html>
```

**Error Responses**:
- **400 Bad Request**: Authentication failed
  ```json
  {
    "message": "Ошибка аутентификации Steam"
  }
  ```
  or
  ```json
  {
    "message": "Неверные данные пользователя Steam"
  }
  ```
- **500 Internal Server Error**: Server error

**Side Effects**:
- Creates a new User document if the Steam ID doesn't exist
- Updates user information (display name, avatar, profile URL) if user exists
- Updates the `lastLogin` timestamp

---

#### GET `/api/auth/me`

Get the currently authenticated user's information.

**Authentication**: Required (JWT)

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Success Response** (200 OK):
```json
{
  "user": {
    "id": "507f1f77bcf86cd799439011",
    "email": "user@example.com",
    "steamId": "76561198058201406",
    "steamDisplayName": "PlayerName",
    "steamAvatar": "https://steamcdn-a.akamaihd.net/steamcommunity/public/images/avatars/...",
    "isAdmin": false
  }
}
```

**Error Responses**:
- **401 Unauthorized**: Missing or invalid token
  ```json
  {
    "message": "Нет токена авторизации"
  }
  ```
  or
  ```json
  {
    "message": "Недействительный токен"
  }
  ```
  or
  ```json
  {
    "message": "Пользователь не найден"
  }
  ```
- **404 Not Found**: User not found in database
  ```json
  {
    "message": "Пользователь не найден"
  }
  ```
- **500 Internal Server Error**: Server error
  ```json
  {
    "message": "Ошибка сервера"
  }
  ```

---

### Profile Endpoints

These endpoints integrate with the OpenDota API to retrieve player profile information and statistics.

#### GET `/api/profile/profile/:steamId`

Get a player's profile information from OpenDota.

**Authentication**: None (public)

**URL Parameters**:
- `steamId` (required): Steam ID (can be SteamID64 or SteamAccountID)

**Success Response** (200 OK):
```json
{
  "profile": {
    "account_id": 98131678,
    "personaname": "PlayerName",
    "name": "Real Name",
    "plus": false,
    "cheese": 0,
    "steamid": "76561198058401406",
    "avatar": "https://steamcdn-a.akamaihd.net/steamcommunity/public/images/avatars/...",
    "avatarmedium": "https://...",
    "avatarfull": "https://...",
    "profileurl": "https://steamcommunity.com/profiles/76561198058401406/",
    "last_login": "2023-04-21T12:34:56.000Z",
    "loccountrycode": "US"
  },
  "rank_tier": 50,
  "leaderboard_rank": null,
  "mmr_estimate": {
    "estimate": 3500
  },
  "_links": {
    "openDotaProfile": "https://www.opendota.com/players/98131678",
    "matches": "/api/stats/76561198058401406"
  }
}
```

**Error Responses**:
- **400 Bad Request**: SteamID not provided
  ```json
  {
    "error": "SteamID не указан"
  }
  ```
- **404 Not Found**: Profile not found or private
  ```json
  {
    "error": "Профиль не найден",
    "message": "Убедитесь, что указан правильный SteamID и профиль не скрыт настройками приватности"
  }
  ```
- **500 Internal Server Error**: Server error
  ```json
  {
    "error": "Ошибка сервера при получении профиля",
    "message": "Пожалуйста, повторите попытку позже"
  }
  ```

**Notes**:
- The endpoint accepts both SteamID64 (e.g., `76561198058401406`) and SteamAccountID (e.g., `98131678`)
- The service automatically converts SteamID64 to SteamAccountID for OpenDota API calls
- Response includes helpful `_links` for related endpoints and external resources

---

#### GET `/api/profile/stats/:steamId`

Get a player's statistics including recent matches, win/loss record, and top heroes.

**Authentication**: None (public)

**URL Parameters**:
- `steamId` (required): Steam ID (can be SteamID64 or SteamAccountID)

**Success Response** (200 OK):
```json
{
  "stats": {
    "totalMatches": 1234,
    "wins": 687,
    "losses": 547,
    "winRate": 55.7,
    "mainRoles": ["Мидер", "Керри", "Саппорт", "Танк", "Универсал"],
    "topHeroes": [
      {
        "hero_id": 1,
        "last_played": 1619020800,
        "games": 150,
        "win": 85,
        "with_games": 150
      }
    ]
  },
  "recentMatches": [
    {
      "id": "6234567890",
      "result": "win",
      "hero": "Anti-Mage",
      "heroIcon": "https://cdn.dota2.com/apps/dota2/images/dota_react/heroes/icons/antimage.png",
      "heroImg": "https://cdn.dota2.com/apps/dota2/images/dota_react/heroes/antimage.png",
      "kills": 12,
      "deaths": 3,
      "assists": 15,
      "date": "2023-04-21"
    }
  ],
  "_links": {
    "profile": "/api/profile/76561198058401406",
    "openDotaStats": "https://www.opendota.com/players/98131678/overview"
  }
}
```

**Fallback Response**: If the profile is private or no match data is available, the endpoint returns mock data:
```json
{
  "stats": {
    "totalMatches": 245,
    "wins": 132,
    "losses": 113,
    "winRate": 53.8,
    "mainRoles": ["Мидер", "Керри"]
  },
  "recentMatches": [
    {
      "id": "1",
      "result": "win",
      "hero": "Pudge",
      "heroIcon": "",
      "heroImg": "",
      "kills": 12,
      "deaths": 6,
      "assists": 15,
      "date": "2023-04-21"
    }
  ]
}
```

**Error Responses**:
- **400 Bad Request**: SteamID not provided
  ```json
  {
    "error": "SteamID не указан"
  }
  ```
- **500 Internal Server Error**: Server error
  ```json
  {
    "error": "Ошибка сервера при получении статистики",
    "message": "Пожалуйста, повторите попытку позже"
  }
  ```

**Notes**:
- Recent matches are limited to the 20 most recent games
- Top heroes are limited to 5 heroes
- Win rate is calculated as `(wins / totalMatches) * 100` and rounded to one decimal place
- The service gracefully falls back to mock data if the OpenDota API is unavailable or the profile is private

---

#### GET `/api/profile/heroes`

Get information about all Dota 2 heroes with their icons and images.

**Authentication**: None (public)

**Success Response** (200 OK):
```json
{
  "1": {
    "name": "Anti-Mage",
    "img": "https://cdn.dota2.com/apps/dota2/images/dota_react/heroes/antimage.png",
    "icon": "https://cdn.dota2.com/apps/dota2/images/dota_react/heroes/icons/antimage.png"
  },
  "2": {
    "name": "Axe",
    "img": "https://cdn.dota2.com/apps/dota2/images/dota_react/heroes/axe.png",
    "icon": "https://cdn.dota2.com/apps/dota2/images/dota_react/heroes/icons/axe.png"
  }
}
```

**Error Responses**:
- **500 Internal Server Error**: Server error
  ```json
  {
    "error": "Ошибка сервера при получении данных о героях",
    "message": "Пожалуйста, повторите попытку позже"
  }
  ```

**Notes**:
- Returns a dictionary keyed by hero ID
- Data is fetched from the OpenDota API
- Returns an empty object `{}` if the API is unavailable
- This endpoint is typically called once and cached on the frontend

---

### Analytics Endpoints

These endpoints provide analytics data from the internal MongoDB database (Player collection).

#### GET `/api/analytics/`

Health check endpoint for the analytics API.

**Authentication**: None (public)

**Success Response** (200 OK):
```json
{
  "message": "Analytics API is working"
}
```

**Notes**:
- This is a test endpoint to verify the analytics service is running

---

#### GET `/api/analytics/:steamId`

Get analytics data for a player from the internal database.

**Authentication**: None (public)

**URL Parameters**:
- `steamId` (required): Steam ID of the player

**Success Response** (200 OK):
```json
{
  "farmEfficiency": 75,
  "visionScore": 85
}
```

**Special Case - Test Data**: For `steamId = "12345"`, returns hardcoded test data:
```json
{
  "farmEfficiency": 75,
  "visionScore": 85
}
```

**Error Responses**:
- **400 Bad Request**: Missing steamId parameter
  ```json
  {
    "message": "SteamId parameter is required"
  }
  ```
  or
  ```json
  {
    "message": "Player stats not available"
  }
  ```
- **404 Not Found**: Player not found in database
  ```json
  {
    "message": "Player not found"
  }
  ```
- **500 Internal Server Error**: Server error
  ```json
  {
    "message": "Server error",
    "error": "Error message",
    "stack": "Stack trace (only in development)"
  }
  ```

**Notes**:
- This endpoint queries the internal MongoDB Player collection, **not** the OpenDota API
- Currently used primarily for testing and internal analytics
- The Player model has limited data compared to the profile endpoints

---

#### POST `/api/analytics/create-test`

Create a test player in the database for testing analytics functionality.

**Authentication**: None (public)

**Request Body**: None

**Success Response** (201 Created):
```json
{
  "message": "Test player created",
  "player": {
    "_id": "507f1f77bcf86cd799439011",
    "steamId": "12345",
    "mmr": 3000,
    "stats": {
      "farmEfficiency": 75,
      "visionScore": 85
    }
  }
}
```

**Error Responses**:
- **400 Bad Request**: Test player already exists (duplicate steamId)
  ```json
  {
    "message": "Test player already exists"
  }
  ```
- **500 Internal Server Error**: Server error

**Notes**:
- This is a **test endpoint** not intended for production use
- Creates a player with hardcoded `steamId: "12345"`
- Will fail if a player with that steamId already exists (unique constraint)

---

### Test Endpoints

#### GET `/api/test`

Simple health check endpoint.

**Authentication**: None (public)

**Success Response** (200 OK):
```json
{
  "message": "Test API is working"
}
```

**Notes**:
- Used to verify the server is running
- Useful for health checks and monitoring

---

## Error Handling

### Global Error Handler

All unhandled errors are caught by the global error handler, which returns:

**Response** (500 Internal Server Error):
```json
{
  "error": "Something went wrong!",
  "message": "Error message",
  "stack": "Stack trace (only in development)"
}
```

The `stack` field is only included when `NODE_ENV !== 'production'`.

### 404 Handler

Routes that don't match any endpoint return:

**Response** (404 Not Found):
```json
{
  "error": "Route not found"
}
```

### Authentication Errors

Authentication middleware (`authMiddleware`) returns:

- **401 Unauthorized**: Missing token
  ```json
  {
    "message": "Нет токена авторизации"
  }
  ```
- **401 Unauthorized**: Invalid token
  ```json
  {
    "message": "Недействительный токен"
  }
  ```
- **401 Unauthorized**: User not found
  ```json
  {
    "message": "Пользователь не найден"
  }
  ```

### Validation Errors

Endpoints using `express-validator` return validation errors in this format:

**Response** (400 Bad Request):
```json
{
  "errors": [
    {
      "msg": "Пожалуйста, укажите корректный email",
      "param": "email",
      "location": "body"
    },
    {
      "msg": "Пароль должен содержать минимум 6 символов",
      "param": "password",
      "location": "body"
    }
  ]
}
```

---

## Frontend Integration

### Authentication Flow Integration

The frontend should implement the following for Steam authentication:

```javascript
// Open Steam login popup
const handleSteamLogin = () => {
  const popup = window.open(
    'http://localhost:5000/api/auth/steam',
    'Steam Login',
    'width=800,height=600'
  );

  // Listen for postMessage from popup
  const messageListener = (event) => {
    if (event.data.type === 'STEAM_AUTH_SUCCESS') {
      const { token, user } = event.data.data;
      
      // Store token (localStorage, Redux, etc.)
      localStorage.setItem('authToken', token);
      
      // Store user data
      setUser(user);
      
      // Clean up listener
      window.removeEventListener('message', messageListener);
      
      // Close popup if still open
      if (popup && !popup.closed) {
        popup.close();
      }
    }
  };

  window.addEventListener('message', messageListener);
};
```

### API Client Setup

Example API client configuration:

```javascript
import axios from 'axios';

const apiClient = axios.create({
  baseURL: 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add token to requests
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Redirect to login or refresh token
      localStorage.removeItem('authToken');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default apiClient;
```

### Suggested React Query Hooks

While there's no frontend code in this repository, here are suggested React Query hooks that would map to these endpoints:

```typescript
// Authentication
useRegisterMutation()      → POST /api/auth/register
useLoginMutation()         → POST /api/auth/login
useGetCurrentUserQuery()   → GET /api/auth/me

// Profile
useGetProfileQuery(steamId)      → GET /api/profile/profile/:steamId
useGetPlayerStatsQuery(steamId)  → GET /api/profile/stats/:steamId
useGetHeroesQuery()              → GET /api/profile/heroes

// Analytics
useGetAnalyticsQuery(steamId)    → GET /api/analytics/:steamId
```

### Example Usage

```typescript
// Get current user
const { data: currentUser } = useGetCurrentUserQuery();

// Get player profile
const { data: profile } = useGetProfileQuery('76561198058401406');

// Get player stats
const { data: stats } = useGetPlayerStatsQuery('76561198058401406');

// Login mutation
const loginMutation = useLoginMutation();
await loginMutation.mutateAsync({
  email: 'user@example.com',
  password: 'password123'
});
```

---

## Unused Endpoints & Follow-up Actions

### Currently Unused Endpoints

The following endpoints are **not actively used by the frontend** and serve primarily as testing or internal tools:

1. **`GET /api/analytics/`** (Analytics health check)
   - Purpose: Test endpoint to verify analytics service is running
   - Status: Test/debug only
   - Action: Consider removing or adding to a `/health` or `/status` endpoint

2. **`POST /api/analytics/create-test`** (Create test player)
   - Purpose: Creates a hardcoded test player for development
   - Status: Development/testing only
   - Action: **Should be removed before production** or protected behind admin authentication
   - Security concern: Currently public and can be called by anyone

3. **`GET /api/analytics/:steamId`** (Get player analytics)
   - Purpose: Retrieves internal analytics from MongoDB Player collection
   - Status: Minimal data available, limited usage
   - Action: Either populate with real analytics data or remove if superseded by OpenDota integration

4. **`GET /api/test`** (Health check)
   - Purpose: Simple health check
   - Status: Useful for monitoring
   - Action: Keep but consider moving to `/health` or `/api/health`

### Potential Improvements

#### 1. Consolidate Health Check Endpoints
```
Current:
  - GET /api/test
  - GET /api/analytics/

Suggested:
  - GET /api/health (overall service health)
  - GET /api/health/analytics (analytics service health)
```

#### 2. Protect Test/Admin Endpoints
Add admin middleware to test endpoints:
```typescript
router.post('/create-test', authMiddleware, adminMiddleware, createTest);
```

#### 3. Add Pagination to Profile Endpoints
The stats endpoint returns 20 recent matches. Consider adding pagination:
```
GET /api/profile/stats/:steamId?limit=20&offset=0
```

#### 4. Add Rate Limiting
Consider adding rate limiting to public endpoints to prevent abuse:
```typescript
import rateLimit from 'express-rate-limit';

const profileLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});

router.get('/profile/:steamId', profileLimiter, getProfile);
```

#### 5. Add Response Caching
Profile and hero data from OpenDota rarely changes. Consider caching:
```typescript
import redis from 'redis';

// Cache profile for 5 minutes
const cachedProfile = await redis.get(`profile:${steamId}`);
if (cachedProfile) {
  return JSON.parse(cachedProfile);
}

const profile = await fetchProfile(steamId);
await redis.setex(`profile:${steamId}`, 300, JSON.stringify(profile));
```

#### 6. Enhance Analytics Endpoints
The analytics endpoints have minimal functionality. Consider:
- Adding more meaningful analytics (e.g., improvement over time, recommendations)
- Populating the Player collection with aggregated data from OpenDota
- Creating computed metrics (skill ratings, performance indicators)

#### 7. Add CORS Configuration
Currently CORS allows all origins (`origin: true`). For production:
```typescript
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
```

#### 8. Add Request Logging
Currently basic logging exists. Consider structured logging:
```typescript
import morgan from 'morgan';
import winston from 'winston';

app.use(morgan('combined', { stream: winston.stream }));
```

#### 9. Add API Versioning
For future-proofing, consider versioning:
```
Current: /api/auth/login
Suggested: /api/v1/auth/login
```

#### 10. Document Environment Variables
Create a `.env.example` file documenting all required environment variables:
```bash
# MongoDB
MONGO_URI=mongodb://localhost:27017/dota-coach

# Authentication
JWT_SECRET=your-secret-key
SESSION_SECRET=your-session-secret

# Steam
STEAM_API_KEY=your-steam-api-key
STEAM_CALLBACK_URL=http://localhost:5000/api/auth/steam/callback
STEAM_REALM=http://localhost:5000/

# Server
PORT=5000
NODE_ENV=development

# Frontend
FRONTEND_URL=http://localhost:3000
```

### Security Considerations

1. **Steam API Key Exposure**: The Steam API key is hardcoded in `passport.ts`. Move to environment variables.

2. **JWT Secret**: Using a default secret key. Ensure strong secrets are used in production.

3. **postMessage Origin**: The Steam callback uses `'*'` as the target origin for postMessage. In production, specify the exact frontend origin:
   ```javascript
   window.opener.postMessage(authData, process.env.FRONTEND_URL);
   ```

4. **Input Validation**: Add validation for SteamID format to prevent injection attacks:
   ```typescript
   const STEAMID_REGEX = /^[0-9]{17}$|^[0-9]{1,10}$/;
   if (!STEAMID_REGEX.test(steamId)) {
     return res.status(400).json({ error: 'Invalid SteamID format' });
   }
   ```

5. **Error Information Disclosure**: Stack traces are exposed in development. Ensure `NODE_ENV=production` in production environments.

---

## Summary

This API provides a comprehensive backend for a Dota 2 coaching/statistics application with:

- ✅ Dual authentication (email/password and Steam OAuth)
- ✅ Integration with OpenDota API for player profiles and statistics
- ✅ Internal analytics database (minimal usage currently)
- ✅ Proper error handling and validation
- ✅ JWT-based session management
- ✅ CORS configuration for frontend integration

**Key Integration Points**:
- `useGetCurrentUserQuery()` → `GET /api/auth/me`
- `useGetProfileQuery(steamId)` → `GET /api/profile/profile/:steamId`
- `useGetPlayerStatsQuery(steamId)` → `GET /api/profile/stats/:steamId`
- Steam authentication uses popup + postMessage pattern

**Immediate Action Items**:
1. Remove or protect `POST /api/analytics/create-test` before production
2. Move Steam API key to environment variables
3. Configure specific CORS origins for production
4. Add rate limiting to public endpoints
5. Create `.env.example` documentation
