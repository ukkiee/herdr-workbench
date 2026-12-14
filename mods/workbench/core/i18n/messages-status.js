// The words of the Status bar: what an item's tooltip says and why a reading failed
// (status-system.js, status-face.js) (i18n.js). Keys start with "status.".

export const en = {
  "status.failed": "{command} failed (exit {code}): {detail}",
  "status.unreadable": "Couldn't read what {command} printed",
  "status.noAnswer": "{command} gave no answer",
  "status.cantRun": "Couldn't run the system commands: {detail}",
  "status.cpu": "CPU {percent}% in use",
  "status.memory": "Memory {used} of {total} GB in use",
  "status.pressure": "Memory pressure {level} · swap {used} of {total} GB in use",
  "status.normal": "normal",
  "status.warning": "warning",
  "status.critical": "critical",
  "status.disk": "Disk {percent}% in use · {free} GB free",
  "status.seconds": { one: "Read 1 second ago", other: "Read {n} seconds ago" },
  "status.minutes": { one: "Read 1 minute ago", other: "Read {n} minutes ago" },
};

export const ko = {
  "status.failed": "{command} 실패(종료 코드 {code}): {detail}",
  "status.unreadable": "{command} 출력을 읽을 수 없습니다",
  "status.noAnswer": "{command}의 답이 없습니다",
  "status.cantRun": "시스템 명령을 실행할 수 없습니다: {detail}",
  "status.cpu": "CPU {percent}% 사용 중",
  "status.memory": "메모리 {total} GB 중 {used} GB 사용 중",
  "status.pressure": "메모리 압력 {level} · 스왑 {total} GB 중 {used} GB 사용 중",
  "status.normal": "보통",
  "status.warning": "경고",
  "status.critical": "위험",
  "status.disk": "디스크 {percent}% 사용 중 · 남은 공간 {free} GB",
  "status.seconds": "{n}초 전에 읽은 값",
  "status.minutes": "{n}분 전에 읽은 값",
};
