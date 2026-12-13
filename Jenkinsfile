
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    environment {
        APP_DIR = 'nodejs-project-manager'
        DOCKER_IMAGE = 'tanweerkhan/nodejs-project-manager'
        DOCKER_CREDENTIALS = 'dockerhub-credentials'
    }

    stages {

        stage('Checkout Code') {
            steps {
                echo 'Checking out GitHub source code...'
                checkout scm
            }
        }

        stage('Verify Environment') {
            steps {
                sh '''
                    echo "Node.js Version:"
                    node --version

                    echo "NPM Version:"
                    npm --version

                    echo "Docker Version:"
                    docker --version
                '''
            }
        }

        stage('Install Dependencies') {
            steps {
                dir("${APP_DIR}") {
                    sh 'npm ci'
                }
            }
        }

        stage('Run Tests') {
            steps {
                dir("${APP_DIR}") {
                    sh 'npm test --if-present'
                }
            }
        }

        stage('Docker Build') {
            steps {
                script {
                    env.IMAGE_TAG = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()
                }

                sh '''
                    docker build \
                      -t "$DOCKER_IMAGE:latest" \
                      -t "$DOCKER_IMAGE:$IMAGE_TAG" \
                      -f "$APP_DIR/Dockerfile" \
                      "$APP_DIR"
                '''
            }
        }

        stage('Docker Hub Login and Push') {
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
                          -u "$DOCKER_USER" \
                          --password-stdin

                        docker push "$DOCKER_IMAGE:latest"
                        docker push "$DOCKER_IMAGE:$IMAGE_TAG"
                    '''
                }
            }
        }
    }

    post {
        success {
            echo 'SUCCESS: Node.js CI/CD Pipeline completed!'
            echo "Docker image: ${DOCKER_IMAGE}:latest"
            echo "Docker tag: ${IMAGE_TAG}"
        }

        failure {
            echo 'FAILED: Check Jenkins Console Output.'
        }

        always {
            sh 'docker logout || true'
        }
    }
}
