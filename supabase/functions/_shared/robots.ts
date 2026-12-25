// robots.txt as RFC 9309 reads it: the group naming us, else the one for
// everyone; the longest matching rule decides, Allow on a tie.

const US = "perfume-price-tracker";

interface Rule {
  allow: boolean;
  path: string;
}

function rulesFor(agent: string, robotsTxt: string): Rule[] | null {
  let found: Rule[] | null = null;
  let applies = false;
  let namingAgents = false;
  for (const line of robotsTxt.split(/\r?\n/)) {
    const [, field, value] =
      line.replace(/#.*/, "").match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/) ?? [];
    switch (field?.toLowerCase()) {
      case "user-agent":
        applies = (namingAgents && applies) || value.toLowerCase() === agent;
        namingAgents = true;
        if (applies) found ??= [];
        break;
      case "allow":
      case "disallow":
        namingAgents = false;
        // An empty rule says nothing.
        if (applies && value) {
          found?.push({ allow: field.toLowerCase() === "allow", path: value });
        }
        break;
    }
  }
  return found;
}

function matches(rule: string, path: string): boolean {
  const ends = rule.endsWith("$");
  const pattern = (ends ? rule.slice(0, -1) : rule).split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${pattern}${ends ? "$" : ""}`).test(path);
}

export function robotsAllows(robotsTxt: string, pathAndQuery: string): boolean {
  const rules = rulesFor(US, robotsTxt) ?? rulesFor("*", robotsTxt) ?? [];
  let decision: Rule = { allow: true, path: "" };
  for (const rule of rules) {
    if (!matches(rule.path, pathAndQuery)) continue;
    const longer = rule.path.length - decision.path.length;
    if (longer > 0 || (longer === 0 && rule.allow)) decision = rule;
  }
  return decision.allow;
}
