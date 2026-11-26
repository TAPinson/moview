import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import PhotoCameraIcon from "@mui/icons-material/PhotoCamera";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import type { AuthUser } from "../../auth/cognito";
import type { UserProfile } from "../../api/profile";
import {
  fetchCurrentUserProfile,
  updateUserProfile,
  uploadProfilePhoto,
} from "../../api/profile";

type ProfileProps = {
  authUser: AuthUser | null;
  userProfile: UserProfile | null;
  onProfileUpdated: (profile: UserProfile) => void;
};

function errorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }

  return "Profile update failed.";
}

export function Profile({
  authUser,
  userProfile,
  onProfileUpdated,
}: ProfileProps) {
  const [username, setUsername] = useState(userProfile?.username ?? "");
  const [firstName, setFirstName] = useState(userProfile?.firstName ?? "");
  const [lastName, setLastName] = useState(userProfile?.lastName ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const hasUnsavedChanges =
    username.trim() !== (userProfile?.username ?? "") ||
    (firstName.trim() || null) !== (userProfile?.firstName ?? null) ||
    (lastName.trim() || null) !== (userProfile?.lastName ?? null);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  async function handlePhotoSelected(file: File) {
    if (!authUser || isUploadingPhoto || isSaving) return;
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setStatus(null);
    setError(null);
    setIsUploadingPhoto(true);
    try {
      await uploadProfilePhoto(authUser, file);
      const refreshedProfile = await fetchCurrentUserProfile(authUser);
      onProfileUpdated(refreshedProfile);
      setStatus("Profile photo uploaded.");
    } catch (caughtError) {
      setError(errorMessage(caughtError));
    } finally {
      setPhotoPreviewUrl(null);
      setIsUploadingPhoto(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authUser || isSaving || isUploadingPhoto || !hasUnsavedChanges) {
      return;
    }

    setStatus(null);
    setError(null);
    setIsSaving(true);

    try {
      await updateUserProfile(authUser, {
        username: username.trim(),
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
      });
      const refreshedProfile = await fetchCurrentUserProfile(authUser);
      onProfileUpdated(refreshedProfile);
      setStatus("Profile saved.");
    } catch (caughtError) {
      setError(errorMessage(caughtError));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="page profile-page">
      <p className="eyebrow">Account</p>
      <h1>Profile</h1>
      <div className="profile-photo-editor">
        <Avatar
          className="profile-photo-preview"
          src={photoPreviewUrl ?? userProfile?.profilePhotoUrl ?? undefined}
          alt="Profile"
        />
        <div className="profile-photo-controls">
          <Button
            component="label"
            variant="outlined"
            startIcon={<PhotoCameraIcon />}
            disabled={!authUser || isUploadingPhoto || isSaving}
          >
            Choose photo
            <input
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={!authUser || isUploadingPhoto || isSaving}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void handlePhotoSelected(file);
              }}
            />
          </Button>
          <p role="status">
            {isUploadingPhoto ? "Uploading profile photo…" : "JPEG, PNG, or WebP. Maximum 5 MB."}
          </p>
        </div>
      </div>
      <form className="profile-form" onSubmit={handleSubmit}>
        <TextField
          label="Username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          required
          fullWidth
        />
        <TextField
          label="First name"
          value={firstName}
          onChange={(event) => setFirstName(event.target.value)}
          fullWidth
        />
        <TextField
          label="Last name"
          value={lastName}
          onChange={(event) => setLastName(event.target.value)}
          fullWidth
        />
        {status && <Alert severity="success">{status}</Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        <Button
          type="submit"
          variant="contained"
          disabled={!authUser || isSaving || isUploadingPhoto || !hasUnsavedChanges}
        >
          {isSaving ? "Saving..." : "Save"}
        </Button>
      </form>
    </main>
  );
}
