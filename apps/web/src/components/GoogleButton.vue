<script setup lang="ts">
import { SIGN_IN_PATH } from '@open-requests/core/localServer'
import signInWithGoogle from '../signInWithGoogle.png'
</script>

<template>
  <a :href="SIGN_IN_PATH" class="block w-fit rounded-sm">
    <img :src="signInWithGoogle" alt="Sign in with Google" width="198" height="44" />
  </a>
</template>
