# 보안 정책

[English](SECURITY.md) | **한국어**

## 지원하는 버전

`main`의 최신 버전만 지원합니다. Workbench에는 태그나 릴리스가 없습니다. 고친 내용은
`main`에 들어갑니다. 받으려면 최신 클론(먼저 `git pull`)에서 `node install.mjs`를 실행하세요.
Herdr 갤러리로 받았어도 이 방법으로 받으며, 레이아웃은 내 `main`으로 다시 만들어집니다.

## 취약점 신고

**취약점은 공개 이슈, 풀 리퀘스트, 토론에 올리지 마세요.** GitHub을 통해 관리자에게
비공개로 신고해 주세요. 저장소의 **Security** 탭에서 **Report a vulnerability**를 누르거나,
[https://github.com/ukkiee/herdr-workbench/security/advisories/new](https://github.com/ukkiee/herdr-workbench/security/advisories/new) 주소로 바로 가면 됩니다.

신고에 담아 주세요:

- 무엇이 문제이고, 그것으로 누가 무엇을 할 수 있는지(영향)
- 재현 단계. 누구나 만들 수 있는 저장소나 파일로 시작하면 좋습니다.
- Herdr 버전(`herdr-app --version`)과 OS. Git 화면이면 git 버전(space가 도는 기계의
  `git --version`), 원격 space가 얽혔다면 그 space가 있는 기계의 OS도
- 클론으로 설치했다면 시험한 Workbench 커밋(그 클론의 `git rev-parse HEAD`)

## 답변

답변과 수정은 할 수 있는 만큼 하며, 정해진 기한은 없습니다. 이후 이야기는 그 비공개 신고
안에서 이어집니다.

## 이 mod가 실행하고 쓰는 것

README의 [실행하고 쓰는 것](README.ko.md#실행하고-쓰는-것) 절에 이 mod가 이 컴퓨터와 다른 기계에서
실행하는 프로그램, 네트워크로 나가는 것, 그리고 저장소, 내 파일, Herdr 앱 홈(키·레이아웃·공유
상태·데이터 폴더), 다른 기계의 홈에 쓰는 것이 있습니다.
