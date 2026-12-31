FROM node:22-alpine
WORKDIR /app
COPY . .
ENV NODE_ENV=production PORT=10000 DATA_DIR=/tmp/asinat-data
EXPOSE 10000
CMD ["node", "server.js"]
