# 1. Use Node as the base
FROM node:20-slim

# 2. Install Python and build essentials
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    python3-venv \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# 3. Set the working directory
WORKDIR /app

# 4. Copy and install Node dependencies
COPY package*.json ./
RUN npm install

# 5. Copy your Python requirements and install them
# (Make sure you have a requirements.txt with rembg, pillow, etc.)
COPY requirements.txt ./
RUN pip3 install --no-cache-dir -r requirements.txt --break-system-packages

# 6. Copy the rest of your code
COPY . .


# Create the directories needed by the script
RUN mkdir -p input_images output_images

# Give the app permission to write to these folders
RUN chmod 777 input_images output_images

# 7. Expose the port Express runs on
EXPOSE 3000

# 8. Start the app
CMD ["node", "index.js"]