
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
    }

    environment {
        APP_DIR = 'nodejs-project-manager'
        DOCKER_IMAGE = 'nodejs-project-manager'
        DOCKER_CREDENTIALS = 'dockerhub-credentials'
    }

    stages {

        // STAGE 1: Checkout Code
        stage('Checkout Code') {
            steps {
                echo 'Checking out source code from GitHub...'
                checkout scm
            }
        }

        // STAGE 2: Node.js Build and Test
        stage('Node.js Build and Test') {
            when {
                anyOf {
                    changeset "nodejs-project-manager/**"
                    changeset ".github/workflows/hello_node_ci.yaml"
                }
            }

            steps {
                dir("${APP_DIR}") {

                    echo 'Checking Node.js version...'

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
            when {
                anyOf {
                    changeset "nodejs-project-manager/**"
                    changeset ".github/workflows/hello_node_ci.yaml"
                }
            }

            steps {
                script {
                    env.IMAGE_TAG = sh(
                        script: 'git rev-parse HEAD',
                        returnStdout: true
                    ).trim()

                    env.DOCKER_USERNAME = 'YOUR_DOCKERHUB_USERNAME'

                    echo 'Building Docker image...'

                    sh """
                        docker build \
                            -t ${DOCKER_USERNAME}/${DOCKER_IMAGE}:latest \
                            -t ${DOCKER_USERNAME}/${DOCKER_IMAGE}:${IMAGE_TAG} \
                            -f ${APP_DIR}/Dockerfile \
                            ${APP_DIR}
                    """
                }
            }
        }

        // STAGE 4: Docker Hub Login
        stage('Docker Hub Login') {
            when {
                anyOf {
                    changeset "nodejs-project-manager/**"
                    changeset ".github/workflows/hello_node_ci.yaml"
                }
            }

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

        // STAGE 5: Docker Push
        stage('Docker Build and Push') {
            when {
                anyOf {
                    changeset "nodejs-project-manager/**"
                    changeset ".github/workflows/hello_node_ci.yaml"
                }
            }

            steps {
                script {
                    def image = "${DOCKER_USERNAME}/${DOCKER_IMAGE}"

                    echo 'Pushing Docker images to Docker Hub...'

                    sh """
                        docker push ${image}:latest
                        docker push ${image}:${IMAGE_TAG}
                    """
                }
            }
        }
    }

    post {
        success {
            echo 'CI/CD Pipeline completed successfully!'
        }

        failure {
            echo 'CI/CD Pipeline failed. Check Jenkins console output.'
        }

        always {
            sh 'docker logout || true'
            echo 'Pipeline execution completed.'
        }
    }
}
