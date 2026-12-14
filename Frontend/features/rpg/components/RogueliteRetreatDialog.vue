<template>
  <v-dialog v-model="open" max-width="460" persistent>
    <v-card class="pa-4">
      <v-card-title class="text-h6">🏕️ Recuo ao Acampamento</v-card-title>
      <v-card-text>
        <p class="mb-2">
          Suas forças chegaram a zero nesta expedição, mas a Guilda resgatou você para o acampamento.
        </p>
        <ul class="pl-4">
          <li>HP e Sanidade restaurados para <strong>70%</strong></li>
          <li>Nível, XP, Moedas, Loot, Conquistas e Skill Tree <strong>preservados</strong></li>
          <li>O Boss atual recuperou <strong>+25%</strong> de vida</li>
        </ul>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="open = false">Voltar à Taverna</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
const open = defineModel<boolean>({ default: false });
</script>
