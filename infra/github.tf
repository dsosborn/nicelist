variable "github_repository" {
  description = "GitHub repository allowed to deploy, as owner/name"
  type        = string
  default     = "dsosborn/nicelist"
}

# GitHub Actions uses immutable OIDC subject claims for this repository.
# Keep the owner/name pattern as well so a claim-format change does not lock CI out.
variable "github_oidc_sub_prefix" {
  description = "Immutable GitHub OIDC subject prefix, without the ref suffix"
  type        = string
  default     = "repo:dsosborn@12370564/nicelist@1445185156"
}

resource "aws_iam_openid_connect_provider" "github" {
  count = local.is_prod && var.github_repository != "" ? 1 : 0

  url             = "https://token.actions.githubusercontent.com"
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = ["6938fd4d98bab03faadb97b34396831e3780aea1"]
}

resource "aws_iam_role" "github_deploy" {
  count = local.is_prod && var.github_repository != "" ? 1 : 0
  name  = "${var.project_name}-github-deploy"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "sts:AssumeRoleWithWebIdentity"
      Principal = {
        Federated = aws_iam_openid_connect_provider.github[0].arn
      }
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
        }
        StringLike = {
          "token.actions.githubusercontent.com:sub" = [
            "repo:${var.github_repository}:*",
            "${var.github_oidc_sub_prefix}:*",
          ]
        }
      }
    }]
  })
}

locals {
  github_qa_roles = local.is_prod && var.github_repository != "" ? {
    audit = {
      name        = "${var.project_name}-github-qa-accounts-audit"
      environment = "qa-accounts"
    }
    accounts = {
      name        = "${var.project_name}-github-qa-accounts"
      environment = "qa-accounts"
    }
    create = {
      name        = "${var.project_name}-github-qa-accounts-create"
      environment = "qa-accounts-create"
    }
  } : {}
}

resource "aws_iam_role" "github_qa" {
  for_each = local.github_qa_roles
  name     = each.value.name

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "sts:AssumeRoleWithWebIdentity"
      Principal = {
        Federated = aws_iam_openid_connect_provider.github[0].arn
      }
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = [
            "repo:${var.github_repository}:environment:${each.value.environment}",
            "${var.github_oidc_sub_prefix}:environment:${each.value.environment}",
          ]
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "github_qa_accounts" {
  for_each = local.github_qa_roles
  name     = each.value.name
  role     = aws_iam_role.github_qa[each.key].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(
      [
        {
          Sid    = "QaCognitoPool"
          Effect = "Allow"
          Action = each.key == "create" ? [
            "cognito-idp:AdminAddUserToGroup",
            "cognito-idp:AdminCreateUser",
            "cognito-idp:AdminSetUserPassword",
            "cognito-idp:CreateGroup",
            "cognito-idp:GetGroup",
            "cognito-idp:ListUsers",
            ] : each.key == "audit" ? [
            "cognito-idp:AdminListGroupsForUser",
            "cognito-idp:GetGroup",
            "cognito-idp:ListUsers",
            "cognito-idp:ListUsersInGroup",
            ] : [
            "cognito-idp:AdminListGroupsForUser",
            "cognito-idp:AdminSetUserPassword",
            "cognito-idp:AdminUpdateUserAttributes",
            "cognito-idp:ListUsers",
          ]
          Resource = aws_cognito_user_pool.main.arn
        },
      ],
      each.key == "audit" ? [] : [
        {
          Sid      = "QaProfiles"
          Effect   = "Allow"
          Action   = ["dynamodb:UpdateItem"]
          Resource = aws_dynamodb_table.profiles.arn
        },
      ],
      each.key == "create" ? [
        {
          Sid      = "QaProfileEmailIndex"
          Effect   = "Allow"
          Action   = ["dynamodb:Query"]
          Resource = "${aws_dynamodb_table.profiles.arn}/index/emailLower-index"
        },
        ] : each.key == "accounts" ? [
        {
          Sid    = "QaRelationships"
          Effect = "Allow"
          Action = [
            "dynamodb:DeleteItem",
            "dynamodb:PutItem",
          ]
          Resource = aws_dynamodb_table.relationships.arn
        },
      ] : [],
    )
  })
}

resource "aws_iam_role_policy" "github_deploy" {
  count = local.is_prod && var.github_repository != "" ? 1 : 0
  name  = "github-deploy"
  role  = aws_iam_role.github_deploy[0].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "SiteAndStateBuckets"
        Effect = "Allow"
        Action = ["s3:*"]
        Resource = [
          aws_s3_bucket.site[0].arn,
          "${aws_s3_bucket.site[0].arn}/*",
          aws_s3_bucket.tfstate[0].arn,
          "${aws_s3_bucket.tfstate[0].arn}/*",
          aws_s3_bucket.images.arn,
          "${aws_s3_bucket.images.arn}/*",
          "arn:aws:s3:::${var.project_name}-*",
          "arn:aws:s3:::${var.project_name}-*/*",
        ]
      },
      {
        Sid      = "ProjectEvents"
        Effect   = "Allow"
        Action   = ["events:*"]
        Resource = "arn:aws:events:${var.aws_region}:${data.aws_caller_identity.current.account_id}:rule/${var.project_name}-*"
      },
      {
        Sid    = "ProjectDynamoTables"
        Effect = "Allow"
        Action = ["dynamodb:*"]
        Resource = [
          "arn:aws:dynamodb:${var.aws_region}:${data.aws_caller_identity.current.account_id}:table/${var.project_name}-*",
          "arn:aws:dynamodb:${var.aws_region}:${data.aws_caller_identity.current.account_id}:table/${var.project_name}-*/index/*",
        ]
      },
      {
        Sid    = "ProjectIamRoles"
        Effect = "Allow"
        Action = ["iam:*"]
        Resource = [
          "arn:aws:iam::${data.aws_caller_identity.current.account_id}:role/${var.project_name}-*",
          "arn:aws:iam::${data.aws_caller_identity.current.account_id}:oidc-provider/token.actions.githubusercontent.com",
        ]
      },
      {
        Sid      = "ProjectSsm"
        Effect   = "Allow"
        Action   = ["ssm:GetParameter", "ssm:GetParameters", "ssm:PutParameter", "ssm:ListTagsForResource"]
        Resource = "arn:aws:ssm:${var.aws_region}:${data.aws_caller_identity.current.account_id}:parameter/${var.project_name}*"
      },
      {
        # DescribeParameters does not accept a parameter ARN.
        Sid      = "DescribeSsm"
        Effect   = "Allow"
        Action   = ["ssm:DescribeParameters"]
        Resource = "*"
      },
      {
        Sid    = "ManagedStackServices"
        Effect = "Allow"
        Action = [
          "cognito-idp:*",
          "appsync:*",
          "cloudfront:*",
          "route53:*",
          "acm:*",
          "ses:*",
          "lambda:*",
          "logs:*",
          "bedrock:InvokeModel",
          "bedrock:Converse",
        ]
        Resource = "*"
      },
    ]
  })
}
