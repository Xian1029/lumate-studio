FROM lumate-web:local AS builder
USER root
WORKDIR /app
ENV NEXT_PUBLIC_API_URL=http://lumate_api:8000/api NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build
FROM lumate-web:local
USER root
COPY --from=builder --chown=opentutor:opentutor /app/.next /app/.next
ENV NEXT_PUBLIC_API_URL=http://lumate_api:8000/api
USER opentutor
