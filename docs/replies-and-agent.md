# Prepare replies

The tool can prepare the next step for each question: a reply, a message to the person who has the missing input, or a note that you must decide.

Claude reads one question at a time, looks in the project files and saves one draft. There are two ways to start it.

**1. With the agent command.** It needs the key in `.env`, and **every run costs money**.

```bash
vp run agent
vp run agent --project "Solar A" --limit 2
```

| Option | What it does |
| --- | --- |
| `--limit 2` | Prepares at most 2 questions. Without it: 5 |
| `--project "Solar A"` | Only this project |
| `--request p01-1` | Only the questions in this email: the first email of thread p01. `vp run cases` shows the threads |
| `--again` | Also replaces drafts that exist |
| `--model NAME` | Uses another Claude model. Without it: `claude-haiku-5-5` |

**The agent does not look at what you cleared,** although the choices are in the same database. Without `--project` or `--request` it may prepare, and charge you for, questions that you have already cleared. The page does not show those drafts.

**2. With the MCP server, in Claude Code or Claude Desktop.** It needs no key here, and your use counts on your own Claude account. In both examples, replace `/PATH/TO/REPOSITORY` with the full path of this repository.

Claude Code, in a terminal:

```bash
claude mcp add open-requests -- node /PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts
```

This registers it for the folder you are in. Add `--scope user` before `open-requests` to have it everywhere.

**With a Postgres server,** the registration needs `DATABASE_URL` too, because the MCP server does not read the `.env` file. Without it, the drafts go into `data/database/` and the page does not show them. Claude keeps this address with its password in its own settings.

```bash
claude mcp add open-requests -e "DATABASE_URL=postgres://..." -- node /PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts
```

Claude Desktop: open Settings, Developer, Edit Config, add this and restart Claude Desktop. If the file already has `mcpServers`, add only the `open-requests` part. Replace `/PATH/TO/NODE` with the answer of `which node`. With a Postgres server, also add `"env": { "DATABASE_URL": "postgres://..." }` after `args`.

```json
{
  "mcpServers": {
    "open-requests": {
      "command": "/PATH/TO/NODE",
      "args": ["/PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts"]
    }
  }
}
```

Then ask, for example: "List the open requests of Solar A and prepare a draft for each."

**After both ways,** reload the page to see the drafts.

| The tools can | The tools cannot |
| --- | --- |
| List open questions and read their emails | Send, change or delete an email |
| Search the files of the same project | Read files of another project |
| Save one draft for each question | Mark a question as answered |
| | Know what you cleared on the page. Name the project or the question that you want |

Fixed rules check each draft before it is saved: the receiver is known, each quote is really in its source, and each number and address comes from the emails or a quoted source. The answer goes to the person who asked. It goes to somebody else only when the person who asked names that person in their own email. Then the person who asked is in copy, and the page shows the copy and the quoted words above the message. When somebody else must give the missing input, two more rules apply. The person who asked gets no date and no promise such as "before your meeting", because nobody knows when the answer comes. And nobody is called "our client" or "our colleague" who is not one. Every message must be in the language that its receiver wrote last, or in a language that the receiver or the person who asked names. The rule says nothing when a text is too short to tell, or when the receiver's email also has words in the language of the message, such as an English notice at the end. The rules cannot prove that an answer is right. **Read every draft before you send it.**

The agent command gives Claude only these tools. Claude Code and Claude Desktop may have other tools, for example for email or the internet. This project does not limit those.

The drafts are in the database. A new draft replaces the old one for the same question. Two programs may save at the same time, for example the agent and Claude Code: one waits for the other, and no draft is lost. The old file `data/drafts/drafts.json` is only read by `vp run import-files`.

If the page says that some saved drafts are not shown, they belong to questions that its finder does not list. Start the page and the agent with the same `--finder`.
