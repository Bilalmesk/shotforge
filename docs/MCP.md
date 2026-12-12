# Driving shotforge from an agent

The MCP server exposes the same core the editor uses. Anything it renders is byte-identical to what the editor would export for the same project.

## Start it

```bash
npm install
npm run build:core
npx tsx packages/agent/src/mcp.ts      # dev
# or, after a build
npx shotforge-mcp                      # stdio
```

Register it with any MCP client (Claude Desktop, Cursor, Codex, your own loop):

```json
{
  "mcpServers": {
    "shotforge": {
      "command": "npx",
      "args": ["-y", "tsx", "/absolute/path/to/shotforge/packages/agent/src/mcp.ts"]
    }
  }
}
```

## Tools

| Tool | Arguments | Returns |
| --- | --- | --- |
| `list_themes` | - | theme ids, layouts, moods, tags |
| `list_store_targets` | - | exact pixel sizes, store, required flag, source URL |
| `create_project` | `path`, `name?`, `app_name?`, `theme?`, `screens?` | project file + screen list |
| `demo_project` | `path` | a filled four-screen demo with generated mock app art |
| `get_project` | `path` | settings, screens, copy, image status |
| `add_screen` | `path`, `headline`, `subhead?`, `badge?`, `image_path?`, `locale?` | the new screen |
| `set_screen_copy` | `path`, `screen`, `locale?`, `headline?`, `subhead?`, `badge?`, `stat?`, `stat_label?`, `stops?` | resolved copy |
| `set_theme` | `path`, `theme`, `screen?` | theme + layout |
| `import_screenshot` | `path`, `screen`, `image_path`, `fit?`, `zoom?` | bytes embedded |
| `render_screen` | `path`, `screen`, `target`, `locale?`, `out_path?` | PNG path and exact dimensions |
| `export_set` | `path`, `out_dir`, `targets?`, `locales?`, `format?` | file count, folder tree, ZIP |
| `validate_project` | `path`, `targets?`, `locales?` | issues + how many images would be produced |

`stat`, `stat_label` and `stops` feed the layouts that feature a number
(`big-number`) or a route line (`timeline`). They are per-screen and
per-language, and nothing is drawn when you leave them out: a layout never
invents a figure for your app.

## A real session

```
> list_themes
31 themes. Aurora (hero-top), Paperlight (magazine), Neon Grid (poster-type), ...

> create_project {"path":"./shots/ledger.json","app_name":"Ledger","theme":"aurora","screens":4}
{"path":"./shots/ledger.json","screens":[{"index":1,"headline":"Say it in one line",...}]}

> set_screen_copy {"path":"./shots/ledger.json","screen":1,"headline":"Every account, one quiet view","subhead":"Balances, bills and spending without the spreadsheet.","badge":"Money, clear"}
{"screen":1,"locale":"en","copy":{"headline":"Every account, one quiet view",...}}

> set_screen_copy {"path":"./shots/ledger.json","screen":1,"locale":"es","headline":"Todas tus cuentas, en una vista"}
{"screen":1,"locale":"es","copy":{"headline":"Todas tus cuentas, en una vista",...}}

> import_screenshot {"path":"./shots/ledger.json","screen":1,"image_path":"./captures/home.png"}
{"screen":1,"bytes":482119,"fit":"cover","zoom":1}

> set_theme {"path":"./shots/ledger.json","theme":"midnightstage","screen":1}
{"theme":"midnightstage","screen":1,"layout":"spotlight"}

> render_screen {"path":"./shots/ledger.json","screen":1,"target":"appstore-iphone-6.9"}
{"path":"shots/screen-1-1320x2868.png","width":1320,"height":2868,"bytes":2718281}

> export_set {"path":"./shots/ledger.json","out_dir":"./shots/out","targets":["appstore-iphone-6.9","play-phone","play-feature-graphic"],"locales":["en","es"]}
{"images":27,"zip":"shots/out/shotforge-set.zip","byTarget":{"appstore-iphone-6.9":8,"play-phone":8,"play-feature-graphic":8}}
```

## The bundle layout

```
out/
  app-store/appstore-iphone-6.9/en/01-every-account-one-quiet-view-en-1320x2868.jpg
  app-store/appstore-iphone-6.9/es/01-todas-tus-cuentas-en-una-vista-es-1320x2868.jpg
  google-play/play-phone/en/...
  google-play/play-feature-graphic/en/01-...-1024x500.jpg
  shotforge-manifest.json
```

The manifest records the project name, theme, timestamp and every file with its pixel size, so an upload script can check what it is about to send.
