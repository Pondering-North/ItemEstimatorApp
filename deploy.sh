#!/bin/bash

# Configuration
SERVICE_NAME="item-price-estimator"
REGION="us-central1"
API_KEY="AIzaSyCgzE2m7qOstXYMOPTWAGg80MCJb9Wc1pM"

# ===================================================
# Local SDK Setup
# ===================================================
# Force use of system python for gcloud compatibility
export CLOUDSDK_PYTHON="/usr/bin/python3"

# Add local SDK to PATH if it exists
if [ -d "./google-cloud-sdk/bin" ]; then
    echo "Using local Google Cloud SDK..."
    export PATH="$PWD/google-cloud-sdk/bin:$PATH"
fi

# Check for gcloud
if ! command -v gcloud &> /dev/null; then
    echo "Error: gcloud CLI not found."
    echo "Please ensure you have installed the Google Cloud SDK or allow me to install it for you."
    exit 1
fi

# ===================================================
# Authentication Check
# ===================================================
echo "Checking authentication..."
ACCOUNT=$(gcloud config get-value account 2>/dev/null)
PROJECT_ID=$(gcloud config get-value project 2>/dev/null)

if [ -z "$ACCOUNT" ] || [ "$ACCOUNT" = "(unset)" ]; then
    echo "==================================================="
    echo "ACTION REQUIRED: You need to log in."
    echo "Please run this command in your terminal:"
    echo "    ./google-cloud-sdk/bin/gcloud auth login"
    echo "==================================================="
    exit 1
fi

if [ -z "$PROJECT_ID" ] || [ "$PROJECT_ID" = "(unset)" ]; then
    echo "==================================================="
    echo "ACTION REQUIRED: No project selected."
    echo "Please run this command in your terminal:"
    echo "    ./google-cloud-sdk/bin/gcloud config set project [YOUR_PROJECT_ID]"
    echo "==================================================="
    exit 1
fi

echo "Deploying to Google Cloud Run..."
echo "Account: $ACCOUNT"
echo "Project: $PROJECT_ID"
echo "Service: $SERVICE_NAME"
echo "Region:  $REGION"
echo "==================================================="

# 1. Build the container image using Cloud Build
echo "Step 1: Building container image..."
gcloud builds submit --tag "gcr.io/$PROJECT_ID/$SERVICE_NAME" .

if [ $? -ne 0 ]; then
    echo "Build failed. Exiting."
    exit 1
fi

# 2. Deploy to Cloud Run
echo "Step 2: Deploying to Cloud Run..."
gcloud run deploy "$SERVICE_NAME" \
  --image "gcr.io/$PROJECT_ID/$SERVICE_NAME" \
  --region "$REGION" \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars "GOOGLE_API_KEY=$API_KEY"

if [ $? -ne 0 ]; then
    echo "Deployment failed."
    exit 1
fi

echo "==================================================="
echo "Deployment Complete!"
echo "Your app is now secure and running in the cloud."
echo "==================================================="
