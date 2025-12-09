# 1단계: 프론트 빌드
FROM node:18-alpine AS build

WORKDIR /app
COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build   # dist 또는 build

# 2단계: Nginx로 서빙
FROM nginx:1.25-alpine

# ✅ 기본 설정 싹 지우기
RUN rm /etc/nginx/conf.d/default.conf

# ✅ 빌드된 정적 파일 복사
COPY --from=build /app/dist /usr/share/nginx/html
# (CRA면 /app/build)

# ✅ 우리가 만든 nginx.conf만 넣기
COPY nginx.conf /etc/nginx/conf.d/nginx.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
