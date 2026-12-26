#!/bin/sh
# Puts SchedLang on Google Cloud Run. Run it in Cloud Shell, or anywhere gcloud is signed in:
#   sh server/deploy.sh
# One copy at most, and none when nobody uses it, so a busy day cannot become a large bill
set -e
gcloud run deploy schedlang \
  --source "$(dirname "$0")" \
  --region asia-south1 \
  --allow-unauthenticated \
  --min-instances 0 --max-instances 1 \
  --cpu 1 --memory 256Mi --timeout 10
