# Security policy

## Current support

Reasoning Router is an early-stage project. The Claude Desktop plugin has been released since 0.2.0 (2026-12-08); the latest release is 0.7.0 (2026-12-26, see [CHANGELOG](CHANGELOG.md)). The OpenCode adapter is unreleased. No security-fix or support commitment has been published for any release; commitments will be published here if they are made.

## Reporting a concern

Please do not include credentials, private prompts, or sensitive repository contents in a public issue. Use GitHub's private vulnerability reporting for this repository if it is enabled. Otherwise, contact the repository owner through a private GitHub channel before disclosing details publicly. No separate security email address is designated.

## Data handling

The intended initial design performs deterministic local classification and does not persist raw prompts or send them to an additional classification service. This is a design goal, not a claim about an existing implementation. Opt-in exceptions exist: the Claude Desktop plugin option `semanticShadow` (from 0.7.0, off by default) sends the current request and the bounded conversation to `claude-haiku-5-5` for a comparison that never changes routing. The option `semanticRouting` (from 0.8.0, also off by default) sends the same data, and the answer may only raise the reasoning demand used for routing.

## Dependencies

Dependencies should be minimized, pinned, and reviewed for security updates. Do not apply forced upgrades without evaluating compatibility and risk.
