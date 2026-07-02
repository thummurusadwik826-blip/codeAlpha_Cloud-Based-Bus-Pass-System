# 🚌 Cloud-Based Bus Pass System

A production-ready, cloud-native bus ticket and pass booking platform built for scalability, reliability, and security. Handles high traffic via auto-scaling, prevents ticket fraud with cryptographic QR codes, and ensures correct pricing through server-side price calculation.

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        CloudFront CDN                           │
└──────────────────────────┬──────────────────────────────────────┘
                           │
┌──────────────────────────▼──────────────────────────────────────┐
│              Application Load Balancer (ALB)                    │
│                  (SSL Termination + WAF)                        │
└────────┬───────────────────────────────────┬────────────────────┘
         │                                   │
┌────────▼────────┐                 ┌────────▼────────┐
│  React Frontend │                 │  Node.js API    │
│  (ECS Fargate)  │                 │  (ECS Fargate)  │
│  Auto-Scaling   │                 │  Auto-Scaling   │
└─────────────────┘                 └────────┬────────┘
                                             │
                          ┌──────────────────┼──────────────────┐
                          │                  │                  │
                 ┌────────▼──────┐  ┌────────▼──────┐  ┌───────▼──────┐
                 │  RDS Postgres │  │ ElastiCache   │  │     S3       │
                 │  (Multi-AZ)   │  │   Redis       │  │  (QR Assets) │
                 └───────────────┘  └───────────────┘  └──────────────┘
```

## ✨ Key Features

| Feature | Implementation |
|---|---|
| **Ticket Loss Prevention** | Cryptographically signed QR codes (HMAC-SHA256), always retrievable from DB |
| **Theft Prevention** | QR codes are single-use, bound to user ID + ticket ID + secret |
| **Incorrect Pricing Prevention** | All prices calculated server-side; client-supplied prices are ignored |
| **High Traffic Handling** | ECS Fargate auto-scaling, ALB, Redis caching, DB connection pooling |
| **Scalability** | Horizontal scaling via ECS, CDN for static assets, Redis session store |
| **Reliability** | Circuit breakers, health checks, Multi-AZ RDS, graceful shutdown |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+  
- Docker & Docker Compose

### 1. Install dependencies
```bash
cd bus-pass-system
npm install
```

### 2. Configure environment
```bash
cp backend/.env.example backend/.env
# Fill in your values
```

### 3. Start with Docker Compose
```bash
docker-compose up -d
```

- **Frontend**: http://localhost:3000  
- **API**: http://localhost:5000  
- **Health**: http://localhost:5000/health

---

## 🗄️ Database

```bash
npm run db:migrate   # Run migrations
npm run db:seed      # Seed sample data
npm run db:reset     # Drop and recreate
```

---

## 🧪 Testing

```bash
npm test                 # All tests
npm run test:backend     # Backend only
npm run test:coverage    # Coverage report
```

---

## ☁️ AWS Deployment

```bash
cd infrastructure/terraform
terraform init
terraform plan -var-file="prod.tfvars"
terraform apply -var-file="prod.tfvars"
```

Push to `main` branch triggers automatic CI/CD via GitHub Actions.

---

## 📁 Project Structure

```
bus-pass-system/
├── backend/
│   ├── src/
│   │   ├── config/        # DB, Redis, app config
│   │   ├── controllers/   # Business logic
│   │   ├── middleware/    # Auth, validation, rate-limit
│   │   ├── models/        # DB query layer
│   │   ├── routes/        # Express routers
│   │   └── utils/         # Logger, QR, pricing
│   ├── tests/
│   ├── Dockerfile
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── services/
│   └── Dockerfile
├── database/
│   ├── migrations/
│   └── seeds/
├── infrastructure/terraform/
├── nginx/nginx.conf
└── docker-compose.yml
```

---

## 🔒 Security

- JWT (15 min access + 7 day refresh) with Redis blacklist
- bcrypt password hashing (12 rounds)
- Helmet security headers
- Rate limiting: 100/15min global, 5/15min auth
- Joi input validation on every endpoint
- Parameterized SQL queries (no injection)
- CORS whitelist
- Audit log for all bookings/payments

---

## 📊 API Reference

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/auth/register | — | Register user |
| POST | /api/auth/login | — | Login |
| POST | /api/auth/logout | ✓ | Logout |
| POST | /api/auth/refresh | — | Refresh token |
| GET | /api/routes | — | List routes |
| GET | /api/routes/search | — | Search routes |
| GET | /api/routes/:id/seats | — | Seat availability |
| POST | /api/tickets/book | ✓ | Book ticket |
| GET | /api/tickets | ✓ | My tickets |
| GET | /api/tickets/:id | ✓ | Ticket + QR |
| DELETE | /api/tickets/:id | ✓ | Cancel |
| POST | /api/tickets/:id/validate | driver/admin | Validate QR |
| POST | /api/passes/purchase | ✓ | Buy pass |
| GET | /api/passes | ✓ | My passes |
| POST | /api/payments/intent | ✓ | Create payment |
| POST | /api/payments/webhook | Stripe | Webhook |
| GET | /health | — | Health check |

---

## 📄 License

MIT
