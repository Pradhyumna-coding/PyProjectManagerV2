# Ideas:
- Allow connecting to github which allows them to see the project created there too in the project structure
- CI/CD with Docker
- Automatic TypeChecking and indexing
- Automatic language identification
- Automatically Generate Documentation from docstrings
# DataModels

## Fastapi models
```
UserBase:
    username
    email
    user_id
    fullname
    disabled
    description
    created_at
UserLogin(UserBase):
    password

Team:
    name
    id
    slug
    description
    created_at
    created_by
    team_lead_id

```


## DB Models / DB Columns
```
users:
    username
    email
    user_id (unique primary)
    fullname 
    disabled
    hashed_password
    created_at
    description

teams:
    team_id (primary key)#auto generated
    team_name
    slug
    description 
    created_at
    created_by # auto
    team_lead_id #

team_members:
    id 
    team_id (foreign key)
    user_id (foreign key)
    role
    joined_at

projects:
    project_id
    project_name
    slug
    description
    is_private
    owner_user_id
    owner_team_id
    default_branch
    created_at
    updated_at

tasks:
    task_id
    project_id (foreign key)
    title
    description
    status
    priority
    created_by (foreign key)
    assigned_to (foreign key)
    created_at
    updated_at

```

# Folders
- For Folder structure viewing use json structure

## Folder structure representation

```
{
    "root" : {
        "id" : "root",
        "name" : "Workspace",
        "items" : [
            {
                "project_id": "",
                "type": "internal",
                "project_slug": "",
                "project_name" : ""
            },
            {
                "id": "",
                "type": "external",
                "project_name": "",
                "url": ""
            }
        ],
        "folders" : [
            {
                "id" : "",
                "name" : "folder_name",
                "items" : [],
                "folders" : [],
            }
        ]

    }
}
```
