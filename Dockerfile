FROM python:3.13-alpine
# tzdata: the alarm rings at local time (TZ in compose.yml)
RUN apk add --no-cache tzdata
WORKDIR /app
COPY . .
EXPOSE 80
CMD ["python3", "server/server.py", "--port", "80", "--data", "/app/data"]
