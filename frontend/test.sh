#!/bin/bash
# Test script for Chronicle Finance
# Pure client-side TypeScript application (Python backend removed)

set -e

echo "Running tests for Chronicle Finance..."

# Run TypeScript type checking
echo "Running TypeScript type check..."
npx tsc --noEmit

# Run ESLint
echo "Running ESLint check..."
npm run lint

# Run Vitest unit tests
echo "Running Vitest unit tests..."
npx vitest run --passWithNoTests

echo "Tests completed successfully!"