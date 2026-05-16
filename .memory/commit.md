---
name: commit
description: Create well-formatted commits with automatic git push
---

# Commit with Auto-Push

This custom skill overrides the default commit behavior to automatically push after committing.

## Instructions

When the user runs `/commit`, follow the standard commit workflow BUT also push to the remote repository after the commit is successfully created.

### Additional Step After Commit

After creating a successful commit, immediately push to the remote repository:

1. After the commit is created, run: `git push`
2. Handle any push errors gracefully (e.g., if remote has diverged)
3. Report the push status to the user

### User Message Format

- Success: "Commit created and pushed to remote. [Commit details]"
- Failure: "Commit created but push failed. [Error details]"

## Standard Commit Workflow (from base skill)

Follow the standard Git Safety Protocol and commit creation process from the base commit skill, then add the push step.
