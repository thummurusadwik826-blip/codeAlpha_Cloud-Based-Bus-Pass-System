variable "aws_region" {
  description = "AWS region to deploy to"
  type        = string
  default     = "eu-west-2"
}

variable "environment" {
  description = "Deployment environment (development | staging | production)"
  type        = string
  default     = "production"
}

variable "project_name" {
  description = "Project name — used as prefix for all resources"
  type        = string
  default     = "buspass"
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.0.0.0/16"
}

# ─── Database ─────────────────────────────────────────────────────────────────

variable "db_instance_class" {
  description = "RDS instance class"
  type        = string
  default     = "db.t3.small"
}

variable "db_password" {
  description = "RDS master password — store in tfvars, never in source control"
  type        = string
  sensitive   = true
}

# ─── Redis ────────────────────────────────────────────────────────────────────

variable "redis_node_type" {
  description = "ElastiCache node type"
  type        = string
  default     = "cache.t3.micro"
}

variable "redis_auth_token" {
  description = "Redis auth token"
  type        = string
  sensitive   = true
}

# ─── ECS ──────────────────────────────────────────────────────────────────────

variable "ecr_repository_url" {
  description = "ECR repository base URL (without image name)"
  type        = string
}

variable "backend_cpu" {
  description = "ECS task CPU units (256 | 512 | 1024 | 2048)"
  type        = number
  default     = 512
}

variable "backend_memory" {
  description = "ECS task memory in MB"
  type        = number
  default     = 1024
}

variable "backend_min_capacity" {
  description = "Minimum number of backend ECS tasks"
  type        = number
  default     = 2
}

variable "backend_max_capacity" {
  description = "Maximum number of backend ECS tasks (auto-scaling ceiling)"
  type        = number
  default     = 20
}

# ─── SSL / Domain ──────────────────────────────────────────────────────────────

variable "acm_certificate_arn" {
  description = "ARN of ACM SSL certificate (must be in us-east-1 for CloudFront)"
  type        = string
}

variable "domain_name" {
  description = "Primary domain name (e.g. buspass.example.com)"
  type        = string
}

# ─── Secrets ──────────────────────────────────────────────────────────────────

variable "jwt_access_secret" {
  description = "JWT access token signing secret"
  type        = string
  sensitive   = true
}

variable "jwt_refresh_secret" {
  description = "JWT refresh token signing secret"
  type        = string
  sensitive   = true
}

variable "stripe_secret_key" {
  description = "Stripe secret API key"
  type        = string
  sensitive   = true
}

variable "stripe_webhook_secret" {
  description = "Stripe webhook signing secret"
  type        = string
  sensitive   = true
}

variable "qr_hmac_secret" {
  description = "HMAC secret for QR code signing"
  type        = string
  sensitive   = true
}
