export interface User {
  username: string
  fullname: string
  email: string
  user_id: string
  disabled: boolean
  description: string
  created_at: string
}

export interface UserSignUp {
  user_id?: string
  username: string
  fullname: string
  email: string
  disabled?: boolean
  description: string
  password: string
}

export interface UserModify {
  fullname?: string
  email?: string
  disabled?: boolean
  description?: string
}

export interface PasswordChange {
  current_password: string
  new_password: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
}
