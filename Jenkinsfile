
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(
            numToKeepStr: '10'
        ))
    }

    environment {
        APP_NAME = 'insight-hub'
        APP_DIR = 'insight_hub'
        DOCKER_IMAGE = 'tanweerkhan/insight_hub'
        DOCKER_CREDENTIALS = 'dockerhub-credentials'
    }

    stages {

        stage('Checkout Code') {
            steps {
                checkout scm
                echo 'InsightHub source code checked out successfully.'
            }
        }

        stage('Verify Environment') {
            steps {
                sh '''
                    echo "Checking build environment..."
                    python3 --version
                    pip3 --version
                    docker --version
                    git --version
                '''
            }
        }

        stage('Install Dependencies') {
            steps {
                dir("${APP_DIR}") {
                    sh '''
                        python3 -m venv venv
                        . venv/bin/activate
                        python -m pip install --upgrade pip
                        pip install -e ".[dev]"
                    '''
                }
            }
        }

        stage('Python Tests') {
            steps {
                dir("${APP_DIR}") {
                    sh '''
                        . venv/bin/activate
                        python -m pytest -v
                    '''
                }
            }
        }

        stage('Docker Build') {
            steps {
                sh '''
                    docker build --no-cache \
                      -t ${DOCKER_IMAGE}:latest \
                      -t ${DOCKER_IMAGE}:${BUILD_NUMBER} \
                      -f ${APP_DIR}/Dockerfile \
                      ${APP_DIR}
                '''
            }
        }

        stage('Docker Image Scan') {
            steps {
                sh '''
                    if command -v trivy >/dev/null 2>&1; then
                        trivy image --exit-code 1 \
                          --severity CRITICAL \
                          ${DOCKER_IMAGE}:latest
                    else
                        echo "WARNING: Trivy is not installed. Skipping image scan."
                    fi
                '''
            }
        }

        stage('Docker Hub Login') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: "${DOCKER_CREDENTIALS}",
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_PASS'
                    )
                ]) {
                    sh '''
                        echo "$DOCKER_PASS" | docker login \
                          -u "$DOCKER_USER" --password-stdin
                    '''
                }
            }
        }

        stage('Push Docker Image') {
            steps {
                sh '''
                    docker push ${DOCKER_IMAGE}:latest
                    docker push ${DOCKER_IMAGE}:${BUILD_NUMBER}
                '''
            }
        }
    }

    post {
        success {
            echo 'SUCCESS: InsightHub pipeline completed successfully.'
        }

        failure {
            echo 'FAILED: Check Jenkins console output for errors.'
        }

        always {
            sh '''
                docker logout || true
            '''
            echo 'InsightHub pipeline execution completed.'
        }
    }
}
