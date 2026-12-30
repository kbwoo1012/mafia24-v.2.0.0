# 마피아24 (ver.1.1.4)

Python (`Starlette` + `Uvicorn` + `WebSocket`) 기반의 실시간 멀티플레이어 마피아 웹 게임입니다.

## 로컬 실행 방법

```powershell
python -m uvicorn server.main:app --host 0.0.0.0 --port 8000
```

실행 후 브라우저에서 `http://localhost:8000` 에 접속해 여러 탭을 열면 혼자서도 멀티플레이어 테스트가 가능합니다.

## 테스트 실행

```powershell
python -m unittest discover -s tests -v
```

## 온라인 공개 링크로 배포하기 (Render 기준)

1. 이 폴더(`mafia-online`)를 GitHub 저장소에 업로드합니다.
2. [Render](https://render.com)에 로그인한 뒤 **New -> Blueprint** 또는 **New -> Web Service**를 선택해 저장소를 연결합니다. (`render.yaml`이 포함되어 있어 자동으로 인식됩니다.)
3. 배포가 완료되면 발급되는 `https://...onrender.com` 주소를 친구들에게 공유하면 바로 함께 플레이할 수 있습니다.
