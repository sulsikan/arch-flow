# arch-flow

[한국어](README.md) | **English**

A data-flow architecture diagram editor

arch-flow is a web editor for drawing architectures in terms of servers and containers, with moving dots that show how data flows through them. There is nothing to install or build.

The editor's interface is in Korean. This page gives each button's Korean label with its meaning in English.

![The editor: data flows as dots, and lines follow when a node is moved](docs/demo.gif)

## Run it

1. Download the repository.

   ```bash
   git clone https://github.com/sulsikan/arch-flow.git
   ```

   Without git, choose **Code → Download ZIP** on the GitHub page and unzip the file.

2. Double-click `index.html` in the folder, or open it from the command line.

   macOS:

   ```bash
   open arch-flow/index.html
   ```

   Windows (Command Prompt):

   ```bat
   start "" "arch-flow\index.html"
   ```

`icons.js`, `mermaid.js`, `route.js` and `config.js` must be in the same folder as `index.html`. Don't move `index.html` on its own.

## Online saving and share links (optional)

Connect [Supabase](https://supabase.com) and the same link opens the saved diagram on any device. Without it, diagrams are saved only in your browser.

1. Create a project in Supabase.
2. Paste all of [`supabase/schema.sql`](supabase/schema.sql) into the SQL Editor and run it.
3. Set the project URL and the public key (publishable or anon). Never use a `secret` or `service_role` key.
   - **Deploying with Vercel:** put them in the environment variables `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, then redeploy. `config.js` is filled in automatically during deployment.
   - **Running locally or hosting elsewhere:** put them directly in `config.js`. Don't commit them to a public repository.
4. Creating new share links is off by default. To turn it on, set the Vercel environment variable `ALLOW_CREATE` to `true`, or change `create` to `true` in `config.js`.
5. Press "공유 링크 만들기" (Create share link) in the editor. The diagram is saved online and its link is copied.

- Anyone who has the link can view and edit the diagram. There is no login, so don't include sensitive information.
- If you lose the link, you can't find the diagram again from the editor. Bookmark it.
- This is not real-time collaboration. Other people's changes appear when you reopen the link or return to the tab. If two people edit the same diagram at once, the editor asks which version to keep.
- To keep using one existing diagram and block new ones, put that diagram's share link in [`supabase/lock.sql`](supabase/lock.sql) and run it. Hiding the button alone is not enough, because diagrams can still be created directly with the public key.
- Unless you lock it, anyone who knows the site's address can create new diagrams, because the deployed site's key is visible to visitors.

## Features

- Every node is a horizontal rectangle of the same size, showing its name, a technology icon and the technology's name.
- Nodes, servers and zones can all be connected to each other with lines, and the lines follow when you move things.
- Arrows automatically go around other nodes. They may cross server and zone boxes.
- Selecting a node, server or zone highlights its lines: blue for outgoing, green for incoming and purple for two-way.
- You can draw several lines between the same two items, as well as two-way lines.
- A server box resizes itself to fit the nodes inside it.
- A zone is a border that groups servers, for example into a cluster or a cloud. Zones can contain other zones, and a zone inside a server can divide up its nodes.
- When you send data from a start node, dots move along the arrows and each node counts how many have arrived.
- Mermaid flowchart syntax turns into a diagram as you type, and editing the diagram updates the syntax.
- You can export to PNG and SVG, and save or load diagrams as JSON files.

## How to use it

| What you want to do | How |
|---|---|
| Connect items | Select a node, server or zone and drag a blue dot on its border to another node, server or zone |
| Move a line | Drag the line, and the nearer end moves. You can also select the line and change "시작" (Start) and "끝" (End) in the settings |
| Make a line two-way | Select the line and choose "양방향" (Two-way) under "방향" (Direction) in the settings |
| Put a node in a server | Drag the node into the server box |
| Group several servers | Press "묶음 그리기" (Draw zone) and drag around the servers |
| Group nodes inside a server | Press "묶음 그리기" (Draw zone) and drag around the nodes in the server |
| Move or edit a zone | Drag its title or border. Click it to change its name and color |
| Add to or remove from a zone | Drag the item into the zone. To take it out, change "바깥 묶음" (Outer zone) in the settings, or "들어 있는 곳" (Located in) for a node |
| Set where data starts | Select a node and turn on "데이터 시작 지점" (Data start point) |
| Change how data is sent on | In the node's settings, choose to send to all, one at a time in turn, or one after another in order |
| Draw with Mermaid | Press "Mermaid 입력" (Mermaid input) on the left and type the syntax |
| Copy the Mermaid syntax | Open "Mermaid 입력" (Mermaid input) and press "문법 복사" (Copy syntax) |
| Zoom in or out | Use the mouse wheel or two fingers |
| Share with a link | Press "공유 링크 만들기" (Create share link), if creating new links is turned on |
| Undo | Ctrl+Z (Cmd+Z on a Mac) |

## Mermaid input

`flowchart` and `graph` are supported. Nodes are placed automatically, and nodes you have moved by hand stay where they are when you edit the syntax. If you change the direction, or add more new nodes than there are existing ones, the whole diagram is laid out again. Press "다시 배치" (Rearrange) to tidy everything at any time.

```mermaid
flowchart LR
  user[User]:::start -->|HTTPS| api
  subgraph s1[Server 1]
    api[API server<br/>FastAPI]
  end
  api --> db[(Main DB<br/>PostgreSQL)]
```

- Text after `<br/>` becomes the technology name. If you leave it out, the editor looks for a technology it knows in the node's name.
- A node marked `:::start` is where data starts. If there are none, data starts from nodes with no incoming lines.
- A `subgraph` that contains another `subgraph` becomes a zone. To make a `subgraph` that holds only nodes into a zone, or to set a zone's color, write `class name zoneBlue`. (`zone`, `zoneBlue`, `zoneGreen`, `zonePurple`, `zoneOrange`)
- To keep a `subgraph` that contains a zone as a server, write `class name server`. Only zones can go directly inside a server, not other servers.
- Write a two-way line as `A <--> B`. If you write the same line several times, it is drawn that many times.
- Node shapes, colors and line styles are ignored. Lines without arrowheads are drawn as arrows. Lines between a box and something inside it are not drawn.

## Good to know

- A diagram that wasn't opened from a share link is saved only in the browser you are using. To move or share it, use "파일로 저장" (Save to file) or a share link.
- Data that reaches a server or zone leaves along that box's lines. If the box has no outgoing lines, the data continues to the nodes inside. If a node has no outgoing lines, the data continues along the lines of the box around it.
- Data also travels along lines that lead back to somewhere it has already been, such as the answer to a request, and stops when it arrives. This keeps data from circling forever in diagrams with loops.
- The moving dots only illustrate the flow. They are not connected to a real system.
- Fonts are loaded from Google Fonts. Without an internet connection, default fonts are used.

## Adding a technology icon

Add one line to `icons.js` in the form `key: [name, color, 24x24 SVG path]`.

The icons come from [Simple Icons](https://simpleicons.org). Each logo is a trademark of its respective owner.
