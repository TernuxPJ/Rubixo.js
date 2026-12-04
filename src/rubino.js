/**
 * Rubino Social Network Client for Rubixo.js (Node.js 18+ & Cloudflare Workers).
 */

const RUBINO_URL = "https://rubino1.iranlms.ir/";
const RUBINO_PLATFORM = Object.freeze({
  app_name: "Main",
  app_version: "2.4.6",
  platform: "PWA",
  package: "m.rubika.ir",
});

export class RubinoClient {
  constructor(accountClient, { url = RUBINO_URL } = {}) {
    this.account = accountClient;
    this.url = url;
  }

  async call(method, input = {}) {
    return this.account.call(method, input, {
      url: this.url,
      apiVersion: "0",
      client: RUBINO_PLATFORM,
    });
  }

  getProfileList({ limit = 10, sort = "FromMax", equal = false } = {}) {
    return this.call("getProfileList", { limit, sort, equal });
  }

  getMyProfileInfo(profileId = null) {
    return this.call("getMyProfileInfo", { profile_id: profileId });
  }

  follow(followeeId, profileId) {
    return this.call("requestFollow", { f_type: "Follow", followee_id: followeeId, profile_id: profileId });
  }

  unfollow(followeeId, profileId) {
    return this.call("requestFollow", { f_type: "Unfollow", followee_id: followeeId, profile_id: profileId });
  }

  createPage(fields) {
    return this.call("createPage", fields);
  }

  updateProfile(fields) {
    return this.call("updateProfile", fields);
  }

  isExistUsername(username) {
    return this.call("isExistUsername", { username: String(username).replace(/^@/, "") });
  }

  getPostByShareLink(shareLink, profileId = null) {
    const shareString = String(shareLink).split("/").pop();
    return this.call("getPostByShareLink", { share_string: shareString, profile_id: profileId });
  }

  addComment({ text, postId, postProfileId, profileId }) {
    return this.call("addComment", {
      content: text,
      post_id: postId,
      post_profile_id: postProfileId,
      profile_id: profileId,
      rnd: Math.floor(Math.random() * 1e10),
    });
  }

  likePost({ postId, postProfileId, profileId }) {
    return this.call("likePostAction", { action_type: "Like", post_id: postId, post_profile_id: postProfileId, profile_id: profileId });
  }

  unlikePost({ postId, postProfileId, profileId }) {
    return this.call("likePostAction", { action_type: "Unlike", post_id: postId, post_profile_id: postProfileId, profile_id: profileId });
  }

  bookmarkPost({ postId, postProfileId, profileId }) {
    return this.call("postBookmarkAction", { action_type: "Bookmark", post_id: postId, post_profile_id: postProfileId, profile_id: profileId });
  }

  unbookmarkPost({ postId, postProfileId, profileId }) {
    return this.call("postBookmarkAction", { action_type: "Unbookmark", post_id: postId, post_profile_id: postProfileId, profile_id: profileId });
  }

  getRecentFollowingPosts({ profileId, limit = 20, sort = "FromMax", maxId = null } = {}) {
    const input = { profile_id: profileId, limit, sort };
    if (maxId) input.max_id = maxId;
    return this.call("getRecentFollowingPosts", input);
  }

  getExplorePosts({ profileId, limit = 20, sort = "FromMax", maxId = null } = {}) {
    const input = { profile_id: profileId, limit, sort };
    if (maxId) input.max_id = maxId;
    return this.call("getExplorePosts", input);
  }

  getProfilePosts({ targetProfileId, profileId, limit = 20, sort = "FromMax", maxId = null } = {}) {
    const input = { target_profile_id: targetProfileId, profile_id: profileId, limit, sort };
    if (maxId) input.max_id = maxId;
    return this.call("getProfilePosts", input);
  }

  deletePost({ postId, profileId }) {
    return this.call("deletePost", { post_id: postId, profile_id: profileId });
  }
}
