# Isaac Study

핑크랩의 NVIDIA Isaac Sim과 Isaac Lab 교육 콘텐츠로 공부하는 비상업적 개인 학습용 PWA입니다. 강의 영상은 YouTube 플레이어와 원본 링크를 통해 재생합니다.

- [Isaac Study 앱](https://monamiko.github.io/isaac-study/)
- [핑크랩 Isaac Sim 55강 커리큘럼](https://pinklab.art/academy/isaac-sim-course/)
- [Isaac Sim 영상 재생목록](https://www.youtube.com/playlist?list=PLF7gKbmQxJ10)
- [펜듈럼 Sim-to-Real 재생목록](https://www.youtube.com/playlist?list=PLTOIVjwmRGRs)
- [핑크랩 실습 문서와 코드](https://github.com/PinkWink/nvidia-dli-lecture)

## 설치와 사용

Android Chrome에서 앱을 연 뒤 **⋮ → 홈 화면에 추가 → 설치**를 선택합니다. Windows에서는 Chrome 또는 Edge 주소창의 설치 아이콘이나 브라우저의 앱 메뉴를 이용할 수 있습니다. 처음에는 온라인으로 앱을 열어 오프라인 데이터를 저장하세요. 원본 영상과 외부 링크는 인터넷 연결이 필요합니다.

공식 55강과 보충 영상, Ubuntu 기초 7강이 전체 진도 분모에 포함됩니다. 영상 주소가 확인되지 않은 강의도 목차와 실습 문서를 읽고 진도를 기록할 수 있습니다. 강의를 열면 재생 가능한 미학습 항목이 ‘학습 중’으로 바뀌며, ‘학습 완료’와 ‘복습 필요’는 강의 화면에서 관리합니다. 강의 노트, 오류 기록, 즐겨찾기, 실습 체크는 브라우저에 저장됩니다.

**설정 → JSON 백업**으로 데이터를 내보낼 수 있습니다. 다른 브라우저 또는 기기에서는 **백업 불러오기**로 가져옵니다. 백업은 기존 데이터를 교체하며 앱의 출처 주소나 브라우저 프로필이 달라지면 저장 공간도 달라집니다.

## 개발과 배포

    python -m http.server 8000 --directory public

[로컬 미리보기](http://localhost:8000/)에서 확인합니다. 앱은 정적 HTML, CSS, JavaScript로 작동합니다. GitHub Pages 소스는 **GitHub Actions**로 선택합니다. 워크플로는 main 변경을 배포하고, 매일 한국 시간 07:23과 15:23경 핑크랩 채널 및 Isaac Sim 재생목록의 공개 피드를 조회합니다. 두 피드 중 하나만 응답해도 수집을 진행합니다. 일정 실행은 GitHub 사정에 따라 지연될 수 있습니다. **Actions → Catalog and GitHub Pages → Run workflow**에서도 확인할 수 있습니다.

| 강의 수집 방식 | 특징 |
| --- | --- |
| 공개 YouTube Atom 피드와 고정 초기 데이터 | API 키 없이 최근 업로드를 확인할 수 있습니다. 피드 수록 범위가 짧아 초기 강의는 공식 커리큘럼과 확인된 재생목록에서 확보했습니다. 재생 시간 메타데이터를 조회하지 못하면 빈 값으로 보존합니다. |
| YouTube Data API | 채널과 재생목록을 페이지 단위로 탐색하고 영상 메타데이터를 구조화된 응답으로 조회할 수 있습니다. API 키 및 할당량 구성이 필요합니다. 향후 이 방법을 도입하면 Actions 시크릿에서 키를 관리합니다. |

키와 서버가 필요 없는 공개 피드를 사용합니다. 자동 연결은 채널 ID 및 시리즈 번호가 확인되는 Isaac Sim·펜듈럼 영상에 적용합니다. 제목 형식이 바뀌거나 오래된 영상이 피드 범위를 벗어나면 카탈로그 검토 또는 영상 직접 추가가 필요합니다. 보충 영상은 영상 ID, 정규 커리큘럼은 강의 번호를 기준으로 식별해 진도를 유지합니다. **강의 목록 업데이트**는 마지막으로 배포된 카탈로그를 가져오며, **앱 업데이트 확인**은 서비스 워커 새 버전을 확인합니다.

## 학습 자료와 업데이트

정규 1~55강에는 강의별 요약, 주요 용어, 실습 순서, Python 예제와 터미널 명령이 있습니다. 12~55강은 [핑크랩 공개 실습 저장소](https://github.com/PinkWink/nvidia-dli-lecture/tree/7075e1f7ad7a827c503f4163eeb6c5b98baad62e)의 각 README를 기준으로 정리했습니다. Python 복습 코드는 앱에서 별도로 작성한 연습입니다. 명령어는 준비가 끝난 환경에서 사용할 주요 단계만 추렸으므로 설치와 선행 조건은 각 강의의 README를 확인하세요. 실습 경로는 Ubuntu의 ~/nvidia-dli-lecture를 기준으로 합니다.

번호가 확인된 새 영상은 기존 강의에 연결하며 새 보충편은 독립된 항목으로 추가합니다. 앱은 실행, 온라인 복귀 및 사용 중 한 시간 간격으로 배포된 목록을 확인합니다. 로컬 진도와 노트는 카탈로그와 별도의 저장 키를 사용합니다. 테스트는 저장소에서 python -B -m unittest discover -s scripts 로 실행합니다.

홈의 **Ubuntu가 처음이라면**에서 [한빛미디어의 Ubuntu 24.04 LTS 기초 강의](https://www.youtube.com/playlist?list=PLVsNizTWUw7HAcyW6bma7trGJfiTSDA44) 중 7개를 볼 수 있습니다. 이미 설치했다면 [기본 명령어](https://monamiko.github.io/isaac-study/#courses/yt-bU-kyhf1WvA)부터 시작하세요. 영상 공개 설명의 챕터 링크와 별도로 만든 터미널 연습을 함께 제공합니다.

초기 영상과 11-1강은 공개 영상 설명 및 실습 문서를 참고했습니다. 과정 소개 영상에는 연결된 공개 자료를 바탕으로 준비 활동을 넣었습니다. 예제 위의 실행 환경과 강의별 원본 링크를 먼저 확인하세요.
