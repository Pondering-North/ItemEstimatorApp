# Use official Node.js image
FROM node:18-slim

# Create app directory
WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

# Expose the info port
EXPOSE 8080

# Command to run the app
CMD [ "node", "server.js" ]
