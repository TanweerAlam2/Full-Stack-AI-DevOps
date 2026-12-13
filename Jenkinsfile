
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

        // STAGE 1: Checkout Code
        stage('Checkout Code') {
            steps {
                echo 'Checking out GitHub repository...'
                checkout scm
            }
        }

        // STAGE 2: Node.js Build and Test
        stage('Node.js Build and Test') {
            steps {
                dir("${APP_DIR}") {
                    echo 'Checking Node.js and NPM versions...'

                    sh '''
                        node --version
                        npm --version
                    '''

                    echo 'Installing dependencies...'
                    sh 'npm ci'

                    echo 'Running application tests...'
                    sh 'npm test --if-present'
                }
            }
        }

        // STAGE 3: Docker Build
        stage('Docker Build') {
            steps {
                script {
                    env.IMAGE_TAG = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()

                    echo "Building Docker image: ${DOCKER_IMAGE}"

                    sh """
                        docker build \
                            -t ${DOCKER_IMAGE}:latest \
                            -t ${DOCKER_IMAGE}:${IMAGE_TAG} \
                            -f ${APP_DIR}/Dockerfile \
                            ${APP_DIR}
                    """
                }
            }
        }

        // STAGE 4: Docker Hub Login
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
                            -u "$DOCKER_USER" \
                            --password-stdin
                    '''
                }
            }
        }

        // STAGE 5: Docker Hub Push
        stage('Docker Build and Push') {
            steps {
                echo 'Pushing images to Docker Hub...'

                sh """
                    docker push ${DOCKER_IMAGE}:latest
                    docker push ${DOCKER_IMAGE}:${IMAGE_TAG}
                """
            }
        }
    }

    post {
        success {
            echo 'SUCCESS: Node.js CI/CD Pipeline completed!'
            echo "Docker Image: ${DOCKER_IMAGE}:latest"
            echo "Docker Tag: ${IMAGE_TAG}"
        }

        failure {
            echo 'FAILED: Check Jenkins Console Output.'
        }

        always {
            sh 'docker logout || true'
            echo 'Pipeline execution completed.'
        }
    }
}
