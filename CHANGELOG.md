# Changelog

## Unreleased

## 1.3.0 - 2026-12-26

- 六種棋都能聯機，最多三支手機一起玩
- 新棋「彈棋」取代打馬：選五顆棋子，往後拉再放開
- 象棋有新棋盤，跳棋有四種棋盤可以選
- 玩法圖卡會動了，三方棋子形狀一樣

In 彈棋 everybody first chooses five pieces out of five kinds, each with something it does best, and
where they stand. Checkers now begin on a smaller board. On small screens the words under the rule
pictures are no longer cut. Phones with an older version cannot join these rooms.

## 1.2.0 - 2026-12-26

- 玩法圖卡會動了，棋子走給你看
- 換了對手，「新的一局」就變成大按鈕
- 三方棋子形狀一樣，記號可在設定打開

Never published: all of it came with 1.3.0.

## 1.1.0 - 2026-12-26

- 多了五種棋：跳棋、黑白棋、軍棋、象棋、打馬
- 玩法改成圖卡，第一次玩會先看到
- 經典暗棋 60 步沒人吃子就和棋

Installed and played on an Android phone. Sound and speed there are not confirmed yet.

### Fixed

- Three Kingdoms games froze after a player was knocked out (275 of 300 random games)
- The last auto-assigned player could not move their own pieces
- A player with no legal action froze the match instead of being knocked out
- The 60-move draw counter lost two per move, and ignored flips that used the last count
- The Three Kingdoms cannon moved one step; it now slides in straight lines (FR-023)
- The board slid under the player badges, and pieces sat off their crossings
- The app drew under the Android status bar, and the back button closed it mid-game
- A side that was out for having no move was knocked out, and counted as lost, a second time
  when its last piece was captured
- Notices came back after undo or after leaving the menu
- The hint wrapped to a second line on phones with a wide font. It now has the full width, shorter
  texts and a fixed height, so the board stays put
- Another side's piece looked picked up when tapped. It now stays down, with corner marks and
  hollow dots of its own, and the hint starts with 「對手的」
- The buttons above the board ran off narrow screens at the largest text size
- A stray light line along the top edge of the board
- The board moved a little when a side became known, because the cards above it grew

### Changed

- How to play is now a few cards to swipe through, one picture and one short line each, in every
  game and before its first one. Every other rule stands behind 詳細
- Classic games end in a draw after 60 actions in a row without a capture, with a warning at 10.
  The computers close in, flip and take more care the longer nobody captures. Phones that play
  together must both have this version
- The app is now called 三人成棋, and TriCrown on phones set to English. The package id is now
  `com.youchenjiang.tricrown`, so it installs next to the old app and starts without its data
- New app icon and splash image: three stacked pieces and a crown, with a one-colour version for
  Android's themed icons
- Icons in place of the text buttons above the board, and a calmer area below them: only the player
  whose turn it is is filled in, one status line, one short countdown. The board is larger.
- The menu holds only the mode, the last setup in one line, and the start button. Opponent, level,
  teaming and cheats moved to a setup page.
- A side's card shows only its pieces left; pressing it lists what it took and lost. The row of captured
  pieces is gone, and who leads on captures shows only when they are about to be counted.
- Marks say what they mean when they show up: the hint names what a rival piece can do, and a press
  on the countdown says what is counted.
- About half as much text. The rules are move diagrams, with the exact rules behind a tap.

### Added

- 象棋, for three sides on one board or for two, and 打馬, a race with three dice from the Song
  dynasty. Six games on the menu now
- A web version, put on GitHub Pages by every merge into main. The browser's back button goes back a
  screen, arrow keys walk over the board, and sounds start with the first press
- Past games: the latest 20 decided games, played back from the menu. They are stored position by
  position, so a later rule change cannot alter how an old game ended
- Computer opponents for both modes, at three levels
- Three Kingdoms: a switch that has the two computers go for you first (off by default)
- Suggested action, legal targets, and one line on how the selected piece moves
- Undo (a flip cannot be taken back, and the button says so), saved game (undo and review survive a restart), results record
- Result dialog, review of a finished game step by step or played back, rules for both modes
- Tap another side's piece to see where it could go
- A choice to stop or watch after being knocked out
- A short introduction before the first game of each mode
- Who got which side, what the other players just did, and a bounce for the winning pieces
- Turn and piece descriptions for screen readers; layouts that hold at the largest text size
- Cheat mode against computers: pick your side and your place in the order, and
  let yourself or the computers see the face-down pieces; kept off the record
- Sounds for flips, moves, captures and wins, made by a program for this app
- Settings page: sound, vibration, and how long the computers wait
- Vibration on captures and at the end
- Wooden board and carved pieces, drawn for this app
- Slide, flip and capture animations; app icon and splash image

### Changed

- Three Kingdoms at level hard is much stronger: it sees what the third side can capture, counts
  captures, and flips only when it pays; hints use the same play

- Three Kingdoms: after 60 actions without a capture, the side still playing that captured the
  most wins; only a tie is a draw
- Player badges show how many pieces each side has captured
- One board component draws both modes, sized from the space it has
- The engine alone rotates turns and ends matches; the store only runs actions
