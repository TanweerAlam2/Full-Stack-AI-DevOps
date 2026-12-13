
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '10'))
    }

    environment {
        APP_DIR = 'springboot-task-manager'
        DOCKER_CREDENTIALS = 'dockerhub-credentials'
        DOCKER_IMAGE = 'tanweerkhan/springboot'
    }

    stages {

        // STAGE 1: Checkout Code
        stage('Checkout Code') {
            steps {
                checkout scm

                script {
                    env.GIT_COMMIT_SHORT = sh(
                        script: 'git rev-parse --short HEAD',
                        returnStdout: true
                    ).trim()

                    env.GIT_COMMIT_FULL = sh(
                        script: 'git rev-parse HEAD',
                        returnStdout: true
                    ).trim()

                    env.GIT_BRANCH_NAME = sh(
                        script: 'git branch --show-current',
                        returnStdout: true
                    ).trim()

                    if (!env.GIT_BRANCH_NAME) {
                        env.GIT_BRANCH_NAME = env.BRANCH_NAME ?: 'main'
                    }

                    env.GIT_BRANCH_TAG = env.GIT_BRANCH_NAME
                        .replaceAll(/[^a-zA-Z0-9_.-]/, '-')
                }
            }
        }

        // STAGE 2: Verify Environment
        stage('Verify Environment') {
            steps {
                sh '''
                    echo "Checking build environment..."
                    java -version
                    mvn -version
                    docker --version
                    git --version
                '''
            }
        }

        // STAGE 3: Maven Build and Test
        stage('Maven Build and Test') {
            steps {
                dir("${APP_DIR}") {
                    sh '''
                        mvn -B clean verify
                    '''
                }
            }

            post {
                always {
                    junit(
                        testResults: "${APP_DIR}/target/surefire-reports/*.xml",
                        allowEmptyResults: true
                    )

                    archiveArtifacts(
                        artifacts: "${APP_DIR}/target/surefire-reports/**",
                        allowEmptyArchive: true
                    )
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

                    script {
                        env.DOCKER_IMAGE = "${DOCKER_USER}/springboot"
                    }
                }
            }
        }

        // STAGE 5: Docker Build
        stage('Docker Build') {
            steps {
                sh '''
                    docker build \
                        -t ${DOCKER_IMAGE}:latest \
                        -t ${DOCKER_IMAGE}:${GIT_COMMIT_FULL} \
                        -t ${DOCKER_IMAGE}:${GIT_BRANCH_TAG} \
                        -f ${APP_DIR}/Dockerfile \
                        ${APP_DIR}
                '''
            }
        }

        // STAGE 6: Docker Push
        stage('Docker Push') {
            steps {
                sh '''
                    docker push ${DOCKER_IMAGE}:latest
                    docker push ${DOCKER_IMAGE}:${GIT_COMMIT_FULL}
                    docker push ${DOCKER_IMAGE}:${GIT_BRANCH_TAG}
                '''
            }
        }
    }

    post {
        success {
            echo 'SUCCESS: Spring Boot CI/CD pipeline completed.'
        }

        failure {
            echo 'FAILED: Check Jenkins console output.'
        }

        always {
            sh 'docker logout || true'
            echo 'Pipeline execution finished.'
        }
    }
}
