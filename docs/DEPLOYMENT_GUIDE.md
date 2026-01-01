# 🚀 Conductor Platform - Complete Deployment Guide

## Overview

This guide covers deploying the **Conductor platform** to production using Kubernetes, including Docker containerization, Kubernetes orchestration, and CI/CD automation.

---

## 📋 Prerequisites

- Kubernetes cluster (EKS, GKE, AKS, or self-hosted)
- kubectl configured
- Docker and Docker registry access
- Domain name with DNS access
- cert-manager installed in cluster (for TLS)
- NGINX Ingress Controller installed

---

## Part 1: Building Docker Images

### Step 1: Build All Service Images

```bash
# Navigate to project root
cd conductor-platform

# Build API image
docker build -f infra/docker/Dockerfile.api -t conductor-api:latest .

# Build WebSocket image
docker build -f infra/docker/Dockerfile.realtime -t conductor-realtime:latest .

# Build Worker image
docker build -f infra/docker/Dockerfile.worker -t conductor-worker:latest .

# Build Frontend image
docker build -f infra/docker/Dockerfile.remix -t conductor-remix:latest .
```

### Step 2: Push to Container Registry

```bash
# Tag images
docker tag conductor-api:latest your-registry/conductor-api:v1.0.0
docker tag conductor-realtime:latest your-registry/conductor-realtime:v1.0.0
docker tag conductor-worker:latest your-registry/conductor-worker:v1.0.0
docker tag conductor-remix:latest your-registry/conductor-remix:v1.0.0

# Push images
docker push your-registry/conductor-api:v1.0.0
docker push your-registry/conductor-realtime:v1.0.0
docker push your-registry/conductor-worker:v1.0.0
docker push your-registry/conductor-remix:v1.0.0
```

---

## Part 2: Kubernetes Deployment

### Step 1: Update Secrets

Edit `infra/kubernetes/00-namespace.yaml` and update the secrets:

```yaml
stringData:
  database-url: "postgresql://user:password@your-postgres-host:5432/conductor"
  redis-url: "redis://your-redis-host:6379"
  rabbitmq-url: "amqp://user:password@your-rabbitmq-host:5672"
  jwt-secret: "your-production-jwt-secret-must-be-32-chars"
  session-secret: "your-production-session-secret"
```

### Step 2: Deploy to Kubernetes

```bash
# Apply namespace and config
kubectl apply -f infra/kubernetes/00-namespace.yaml

# Deploy services
kubectl apply -f infra/kubernetes/01-api-deployment.yaml
kubectl apply -f infra/kubernetes/02-realtime-deployment.yaml
kubectl apply -f infra/kubernetes/03-worker-deployment.yaml

# Deploy ingress
kubectl apply -f infra/kubernetes/04-ingress.yaml
```

### Step 3: Verify Deployment

```bash
# Check namespace
kubectl get all -n conductor

# Check pods
kubectl get pods -n conductor

# Check services
kubectl get services -n conductor

# Check ingress
kubectl get ingress -n conductor
```

---

## Part 3: CI/CD with GitHub Actions

### Step 1: Configure Repository Secrets

In your GitHub repository, add these secrets:

- `GITHUB_TOKEN` (automatically available)
- `KUBE_CONFIG` (base64-encoded kubeconfig file)

To get your kubeconfig:

```bash
cat ~/.kube/config | base64
```

### Step 2: Update Image Registry

In `.github/workflows/ci-cd.yml`, update the registry:

```yaml
env:
  REGISTRY: ghcr.io  # or your registry
  IMAGE_NAME: ${{ github.repository }}
```

### Step 3: Trigger Deployment

Push to main branch:

```bash
git add .
git commit -m "Deploy to production"
git push origin main
```

The CI/CD pipeline will:
1. Run tests
2. Build Docker images
3. Push to registry
4. Deploy to Kubernetes
5. Verify deployment

---

## Part 4: DNS and TLS Setup

### Step 1: Configure DNS

Point your domains to the Ingress load balancer IP:

```bash
# Get external IP
kubectl get ingress conductor-ingress -n conductor

# Add A records:
# conductor.example.com -> LOAD_BALANCER_IP
# api.conductor.example.com -> LOAD_BALANCER_IP
# ws.conductor.example.com -> LOAD_BALANCER_IP
```

### Step 2: Install cert-manager

```bash
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml
```

### Step 3: Create ClusterIssuer

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: your-email@example.com
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
    - http01:
        ingress:
          class: nginx
```

Apply it:

```bash
kubectl apply -f cluster-issuer.yaml
```

Certificates will be automatically provisioned!

---

## Part 5: Monitoring and Observability

### Install Prometheus & Grafana

```bash
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo update

helm install prometheus prometheus-community/kube-prometheus-stack \
  --namespace monitoring \
  --create-namespace
```

### Access Grafana

```bash
kubectl port-forward -n monitoring svc/prometheus-grafana 3001:80
```

Visit http://localhost:3001 (admin/prom-operator)

---

## Part 6: Scaling and Performance

### Horizontal Pod Autoscaling

HPAs are already configured. Monitor with:

```bash
kubectl get hpa -n conductor
```

### Vertical Scaling

Adjust resource requests/limits in deployment files as needed.

### Database Scaling

Use read replicas for PostgreSQL:

```yaml
- name: DATABASE_READ_URL
  value: "postgresql://user:pass@postgres-replica:5432/conductor"
```

---

## Part 7: Backup and Disaster Recovery

### Database Backups

```bash
# Automated backup script
kubectl create cronjob postgres-backup \
  --image=postgres:16 \
  --schedule="0 2 * * *" \
  --namespace=conductor \
  -- pg_dump -h postgres -U conductor conductor > /backups/backup-$(date +%Y%m%d).sql
```

### Secrets Backup

```bash
kubectl get secret conductor-secrets -n conductor -o yaml > conductor-secrets-backup.yaml
```

---

## Part 8: Troubleshooting

### Check Pod Logs

```bash
kubectl logs -f deployment/conductor-api -n conductor
kubectl logs -f deployment/conductor-realtime -n conductor
kubectl logs -f deployment/conductor-worker -n conductor
```

### Describe Pod Issues

```bash
kubectl describe pod <pod-name> -n conductor
```

### Exec into Pod

```bash
kubectl exec -it <pod-name> -n conductor -- sh
```

### Force Rollout Restart

```bash
kubectl rollout restart deployment/conductor-api -n conductor
```

---

## 🎯 Production Checklist

### Security
- [x] HTTPS/TLS enabled
- [x] Secrets stored in Kubernetes Secrets
- [x] Network policies configured
- [ ] WAF enabled
- [ ] Container scanning in CI
- [ ] Regular security audits

### Performance
- [x] Horizontal Pod Autoscaling enabled
- [x] Resource limits set
- [x] Redis caching enabled
- [ ] CDN for static assets
- [ ] Database query optimization
- [ ] Load testing completed

### Reliability
- [x] Health checks configured
- [x] Multiple replicas running
- [x] Graceful shutdown handling
- [ ] Circuit breakers implemented
- [ ] Backup strategy in place
- [ ] Disaster recovery plan documented

### Observability
- [x] Logging centralized
- [x] Metrics collected
- [ ] Distributed tracing enabled
- [ ] Alerts configured
- [ ] Dashboards created
- [ ] On-call rotation established

---

## 🚀 Quick Commands Reference

### Deployment

```bash
# Deploy all services
kubectl apply -f infra/kubernetes/

# Update specific service
kubectl set image deployment/conductor-api api=your-registry/conductor-api:v1.1.0 -n conductor

# Rollback deployment
kubectl rollout undo deployment/conductor-api -n conductor
```

### Monitoring

```bash
# Watch pods
kubectl get pods -n conductor -w

# Top pods (resource usage)
kubectl top pods -n conductor

# Check HPA status
kubectl get hpa -n conductor
```

### Debugging

```bash
# Port forward to service
kubectl port-forward svc/conductor-api 4000:80 -n conductor

# Get events
kubectl get events -n conductor --sort-by='.lastTimestamp'

# Describe all resources
kubectl describe all -n conductor
```

---

## 📊 Estimated Costs (AWS EKS example)

| Resource | Type | Monthly Cost |
|----------|------|--------------|
| EKS Cluster | Control Plane | $70 |
| EC2 Instances | 3x t3.medium | $100 |
| RDS PostgreSQL | db.t3.medium | $80 |
| ElastiCache Redis | cache.t3.micro | $15 |
| Application Load Balancer | - | $20 |
| Data Transfer | ~500GB | $45 |
| **Total** | | **~$330/month** |

*Scale as needed based on traffic*

---

## 🎓 Next Steps

1. **Set up monitoring alerts** via Alertmanager/PagerDuty
2. **Implement blue-green deployment** for zero-downtime releases
3. **Add Istio/Linkerd** for advanced traffic management
4. **Configure global CDN** for edge caching
5. **Set up multi-region** for geo-redundancy
6. **Implement chaos engineering** with Chaos Mesh
7. **Add observability** with Jaeger for distributed tracing

---

**Your Conductor platform is now production ready! 🎉**
